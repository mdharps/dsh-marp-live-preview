import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { ApiError } from './deck-service.js'

/** Repo-owned validation commands the chat panel may offer to run. */
export const CHECKS_MANIFEST_PATH = '.marp/checks.json'

const MAX_CHECKS = 20
const MAX_OUTPUT_CHARS = 20000
const DEFAULT_TIMEOUT_MS = 120000
const MAX_TIMEOUT_MS = 600000

function invalidManifest(message) {
  return new ApiError(422, 'invalid_checks', `The deck checks manifest is not valid: ${message}`)
}

/**
 * Read and validate the workspace's optional `.marp/checks.json` manifest.
 *
 * Shape:
 *   { "label": "optional heading",
 *     "checks": [{ "id": "type-floor", "label": "Type floor",
 *                  "command": "py", "args": ["-3", "tools/check.py", "{deck}"],
 *                  "timeoutMs": 120000 }] }
 *
 * Commands are spawned without a shell. `{deck}` in an argument becomes the
 * deck's absolute path and `{workspace}` the workspace root. The manifest is
 * repo source; the plugin itself carries no MarpBasic-specific commands.
 *
 * @param {string} workspacePath
 */
export async function loadChecksManifest(workspacePath) {
  const file = path.join(workspacePath, CHECKS_MANIFEST_PATH)
  let raw
  try {
    raw = await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { label: '', checks: [] }
    throw error
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw invalidManifest('it is not valid JSON.')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw invalidManifest('the root must be an object.')
  }
  const list = parsed.checks
  if (!Array.isArray(list)) throw invalidManifest('"checks" must be an array.')
  if (list.length > MAX_CHECKS) throw invalidManifest(`there can be at most ${MAX_CHECKS} checks.`)
  const ids = new Set()
  const checks = list.map((entry, index) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw invalidManifest(`check ${index + 1} must be an object.`)
    }
    const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : ''
    if (!id) throw invalidManifest(`check ${index + 1} needs an id.`)
    if (ids.has(id)) throw invalidManifest(`check id "${id}" is repeated.`)
    ids.add(id)
    const command = typeof entry.command === 'string' ? entry.command.trim() : ''
    if (!command) throw invalidManifest(`check "${id}" needs a command.`)
    const args = entry.args === undefined ? [] : entry.args
    if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
      throw invalidManifest(`check "${id}" has non-string args.`)
    }
    const label = typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim() : id
    const timeoutMs = entry.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : entry.timeoutMs
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMEOUT_MS) {
      throw invalidManifest(`check "${id}" has an invalid timeoutMs.`)
    }
    return { id, label, command, args, timeoutMs }
  })
  return {
    label: typeof parsed.label === 'string' ? parsed.label.trim() : '',
    checks,
  }
}

/** @param {string} value */
function clipped(value) {
  if (value.length <= MAX_OUTPUT_CHARS) return value
  return `${value.slice(0, MAX_OUTPUT_CHARS)}\n… output truncated at ${MAX_OUTPUT_CHARS} characters`
}

/**
 * Run one manifest command without a shell and collect bounded output.
 * @param {{id:string,label:string,command:string,args:string[],timeoutMs:number}} check
 * @param {string} workspacePath
 * @param {string} deckPath
 */
function runOne(check, workspacePath, deckPath) {
  return new Promise((resolve) => {
    const started = Date.now()
    let settled = false
    let stdout = ''
    let stderr = ''
    let stdoutCapped = false
    let stderrCapped = false
    let timedOut = false
    let timer

    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve({
        id: check.id,
        label: check.label,
        durationMs: Date.now() - started,
        stdout: `${clipped(stdout)}${stdoutCapped ? '\n… output truncated' : ''}`.trim(),
        stderr: `${clipped(stderr)}${stderrCapped ? '\n… output truncated' : ''}`.trim(),
        ...result,
      })
    }
    const append = (current, chunk, capped) => {
      if (current.length >= MAX_OUTPUT_CHARS) return { text: current, capped: true }
      const room = MAX_OUTPUT_CHARS - current.length
      const text = chunk.length > room ? chunk.slice(0, room) : chunk
      return { text: current + text, capped: capped || chunk.length > room }
    }

    let child
    try {
      child = spawn(
        check.command,
        check.args.map((arg) => arg.replaceAll('{deck}', deckPath).replaceAll('{workspace}', workspacePath)),
        { cwd: workspacePath, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] },
      )
    } catch (error) {
      finish({ ok: false, exitCode: null, timedOut: false, error: error?.message || String(error) })
      return
    }

    timer = setTimeout(() => {
      timedOut = true
      try { child.kill() } catch { /* already exited */ }
    }, check.timeoutMs)

    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => {
      const next = append(stdout, String(chunk), stdoutCapped)
      stdout = next.text
      stdoutCapped = next.capped
    })
    child.stderr?.on('data', (chunk) => {
      const next = append(stderr, String(chunk), stderrCapped)
      stderr = next.text
      stderrCapped = next.capped
    })
    child.on('error', (error) => {
      finish({ ok: false, exitCode: null, timedOut, error: error?.message || String(error) })
    })
    child.on('close', (exitCode) => {
      finish({ ok: exitCode === 0 && !timedOut, exitCode, timedOut, error: timedOut ? `Timed out after ${check.timeoutMs} ms` : '' })
    })
  })
}

/**
 * Run every check declared by the workspace against one deck.
 * @param {string} workspacePath
 * @param {string} deckPath
 */
export async function runDeckChecks(workspacePath, deckPath) {
  const manifest = await loadChecksManifest(workspacePath)
  const results = []
  for (const check of manifest.checks) {
    results.push(await runOne(check, workspacePath, deckPath))
  }
  return {
    label: manifest.label,
    passed: results.every((result) => result.ok),
    results,
  }
}
