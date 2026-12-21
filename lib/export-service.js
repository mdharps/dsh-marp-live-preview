import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { ApiError } from './deck-service.js'
import { runProcess, sanitizeGitMessage } from './git-service.js'

const PLUGIN_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const EXPORT_FORMATS = new Set(['html', 'pptx', 'pdf'])
const MAX_CONTENT_BYTES = 5 * 1024 * 1024
const DEFAULT_TIMEOUTS = { html: 60_000, pptx: 180_000, pdf: 180_000 }

function displayFormat(format) {
  if (format === 'pptx') return 'PowerPoint'
  if (format === 'pdf') return 'PDF'
  return 'HTML'
}

/** @param {unknown} value */
export function normalizeExportFormat(value) {
  if (value === undefined || value === null || value === '') return 'html'
  const format = String(value).trim().toLowerCase().replace(/^\./, '')
  if (format === 'htm') return 'html'
  if (format === 'powerpoint') return 'pptx'
  if (!EXPORT_FORMATS.has(format)) {
    throw new ApiError(400, 'invalid_export_format', 'Choose HTML, PowerPoint (.pptx) or PDF.')
  }
  return format
}

/** @param {NodeJS.ProcessEnv} env */
export function findExportBrowser(env = process.env) {
  if (env.MARP_PREVIEW_BROWSER_PATH && existsSync(env.MARP_PREVIEW_BROWSER_PATH)) return env.MARP_PREVIEW_BROWSER_PATH
  const candidates = []
  if (process.platform === 'win32') {
    const programFiles = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files'
    const programFilesX86 = env['ProgramFiles(x86)'] || env.PROGRAMFILES_X86 || 'C:\\Program Files (x86)'
    const localAppData = env.LOCALAPPDATA || ''
    for (const root of [programFiles, programFilesX86, localAppData]) {
      if (!root) continue
      candidates.push(
        path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(root, 'Chromium', 'Application', 'chrome.exe'),
      )
    }
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    )
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium')
  }
  return candidates.find((candidate) => existsSync(candidate)) || ''
}

/** @param {NodeJS.ProcessEnv} env */
export function findChromeExecutable(env = process.env) {
  if (env.MARP_PREVIEW_CHROME_PATH && existsSync(env.MARP_PREVIEW_CHROME_PATH)) return env.MARP_PREVIEW_CHROME_PATH
  const candidates = []
  if (process.platform === 'win32') {
    const programFiles = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files'
    const programFilesX86 = env['ProgramFiles(x86)'] || env.PROGRAMFILES_X86 || 'C:\\Program Files (x86)'
    const localAppData = env.LOCALAPPDATA || ''
    for (const root of [programFiles, programFilesX86, localAppData]) {
      if (root) candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium')
  }
  return candidates.find((candidate) => existsSync(candidate)) || ''
}

/** @param {NodeJS.ProcessEnv} env */
export function findPowerPointExecutable(env = process.env) {
  if (env.MARP_PREVIEW_POWERPOINT_PATH && existsSync(env.MARP_PREVIEW_POWERPOINT_PATH)) return env.MARP_PREVIEW_POWERPOINT_PATH
  const candidates = []
  if (process.platform === 'win32') {
    const programFiles = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files'
    const programFilesX86 = env['ProgramFiles(x86)'] || env.PROGRAMFILES_X86 || 'C:\\Program Files (x86)'
    for (const root of [programFiles, programFilesX86]) {
      for (const version of ['Office16', 'Office15', 'Office14', 'Office12']) {
        candidates.push(path.join(root, 'Microsoft Office', 'root', version, 'POWERPNT.EXE'))
        candidates.push(path.join(root, 'Microsoft Office', version, 'POWERPNT.EXE'))
      }
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Microsoft PowerPoint.app/Contents/MacOS/Microsoft PowerPoint')
  }
  return candidates.find((candidate) => existsSync(candidate)) || ''
}

function launchDetached(spawnImpl, command, args, env) {
  return new Promise((resolve, reject) => {
    let settled = false
    let child
    try {
      const launchEnv = { ...process.env, ...env }
      delete launchEnv.ELECTRON_RUN_AS_NODE
      child = spawnImpl(command, args, { detached: true, stdio: 'ignore', windowsHide: false, env: launchEnv })
    } catch (error) {
      reject(error)
      return
    }
    child.once('error', (error) => {
      if (settled) return
      settled = true
      reject(error)
    })
    child.once('spawn', () => {
      if (settled) return
      settled = true
      child.unref?.()
      resolve()
    })
  })
}

/**
 * Open a finished export with the app the user expects: Chrome (or the
 * closest installed Chromium browser) for HTML, Microsoft PowerPoint for
 * PPTX when installed, and the OS default viewer for PDF. The child is
 * detached, so closing/switching the panel never closes the viewer.
 *
 * @param {string} filePath
 * @param {'html'|'pptx'|'pdf'} format
 * @param {{platform?:NodeJS.Platform, env?:NodeJS.ProcessEnv, spawnImpl?:typeof spawn}} [options]
 */
export async function openExportedFile(filePath, format, { platform = process.platform, env = process.env, spawnImpl = spawn } = {}) {
  const openDefault = async (fallbackCommand, fallbackArgs) => {
    if (platform === 'win32') {
      const explorer = path.join(env.SystemRoot || env.windir || 'C:\\Windows', 'explorer.exe')
      await launchDetached(spawnImpl, existsSync(explorer) ? explorer : 'explorer.exe', [filePath], env)
      return { opened: true, opener: 'file-association', application: format === 'pdf' ? 'default PDF viewer' : 'default application' }
    }
    if (platform === 'darwin') {
      await launchDetached(spawnImpl, 'open', [filePath], env)
      return { opened: true, opener: 'open', application: 'default application' }
    }
    await launchDetached(spawnImpl, fallbackCommand, fallbackArgs, env)
    return { opened: true, opener: 'xdg-open', application: 'default application' }
  }

  if (format === 'html') {
    const chrome = findChromeExecutable(env)
    if (chrome) {
      await launchDetached(spawnImpl, chrome, [filePath], env)
      return { opened: true, opener: 'chrome', application: 'Chrome' }
    }
    const browser = findExportBrowser(env)
    if (browser) {
      await launchDetached(spawnImpl, browser, [filePath], env)
      const edge = /msedge(?:\.exe)?$/i.test(browser)
      return { opened: true, opener: edge ? 'edge' : 'chromium', application: edge ? 'Microsoft Edge' : 'Chromium' }
    }
    return openDefault('xdg-open', [filePath])
  }

  if (format === 'pptx') {
    const powerPoint = findPowerPointExecutable(env)
    if (powerPoint) {
      await launchDetached(spawnImpl, powerPoint, [filePath], env)
      return { opened: true, opener: 'powerpoint', application: 'Microsoft PowerPoint' }
    }
    return openDefault('xdg-open', [filePath])
  }

  return openDefault('xdg-open', [filePath])
}

function exportNodeRuntime(env, explicit) {
  if (explicit) return explicit
  if (env.DSH_NODE_EXECUTABLE) return env.DSH_NODE_EXECUTABLE
  if (process.versions?.electron) return process.execPath
  return 'node'
}

function normalizeLineEndings(value) {
  return String(value).replace(/\r\n?/g, '\n')
}

/**
 * HTML, PPTX and PDF export for the active deck. Marp CLI is the official
 * converter: HTML uses the Bespoke web player; PPTX and PDF render through
 * headless Chrome. Output replaces the same-named sibling file atomically, so
 * relative lesson assets continue to resolve for HTML. After a successful
 * export the matching viewer is launched: Chrome for HTML, PowerPoint for
 * PPTX, and the OS default for PDF.
 *
 * @param {{
 *   decks: ReturnType<typeof import('./deck-service.js').createDeckService>,
 *   root?: string,
 *   env?: NodeJS.ProcessEnv,
 *   nodeExecutable?: string,
 *   cliPath?: string,
 *   browserPath?: string,
 *   runProcess?: typeof runProcess,
 *   openFile?: typeof openExportedFile,
 *   now?: () => number,
 *   fsImpl?: typeof fs,
 *   randomUUID?: () => string,
 *   timeouts?: {html?: number, pptx?: number},
 * }} options
 */
export function createExportService({
  decks,
  root = PLUGIN_ROOT,
  env = process.env,
  nodeExecutable,
  cliPath = path.join(root, 'node_modules', '@marp-team', 'marp-cli', 'marp-cli.js'),
  browserPath = findExportBrowser(env),
  runProcess: run = runProcess,
  openFile = openExportedFile,
  now = Date.now,
  fsImpl = fs,
  randomUUID: makeUuid = randomUUID,
  timeouts = {},
} = {}) {
  if (!decks || typeof decks.readDeck !== 'function') throw new Error('createExportService requires a deck service.')
  const runtime = exportNodeRuntime(env, nodeExecutable)
  const timeoutFor = { ...DEFAULT_TIMEOUTS, ...timeouts }
  let mutex = Promise.resolve()

  function exclusive(task) {
    const result = mutex.then(task, task)
    mutex = result.then(() => undefined, () => undefined)
    return result
  }

  async function exportDeck({ path: requestedPath, format, content, autoOpen = true } = {}) {
    return exclusive(async () => {
      const outputFormat = normalizeExportFormat(format)
      if (!existsSync(cliPath)) {
        throw new ApiError(503, 'export_unavailable', 'The Marp export tools are not installed. Run npm install in the plugin folder and reload DSH.')
      }
      let deck
      try {
        deck = await decks.readDeck(requestedPath)
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw error
      }
      if (content !== undefined && typeof content !== 'string') {
        throw new ApiError(400, 'invalid_export_content', 'The export content must be the deck Markdown.')
      }
      if (typeof content === 'string' && Buffer.byteLength(content, 'utf8') > MAX_CONTENT_BYTES) {
        throw new ApiError(413, 'deck_too_large', 'This deck is too large to export safely.')
      }
      const directory = path.dirname(deck.path)
      const baseName = path.basename(deck.path, path.extname(deck.path))
      const outputName = `${baseName}.${outputFormat}`
      const outputPath = path.join(directory, outputName)
      const relativePath = path.posix.join(path.posix.dirname(deck.relativePath), outputName)
      let replaced = false
      const temporaryInput = path.join(directory, `.marp-export-${makeUuid()}.md`)
      const temporaryOutput = path.join(directory, `.marp-export-${makeUuid()}.${outputFormat}`)
      let inputPath = deck.path
      try {
        try {
          const targetStat = await fsImpl.stat(outputPath)
          if (targetStat.isDirectory()) {
            throw new ApiError(409, 'export_target_is_directory', `A folder named ${outputName} already exists beside this deck. Rename that folder before exporting.`)
          }
          replaced = true
        } catch (error) {
          if (error instanceof ApiError) throw error
          if (error?.code !== 'ENOENT') throw error
        }
        if (typeof content === 'string' && normalizeLineEndings(content) !== deck.content) {
          await fsImpl.writeFile(temporaryInput, content, 'utf8')
          inputPath = temporaryInput
        }
        const args = [
          cliPath,
          inputPath,
          '--output', temporaryOutput,
          '--allow-local-files',
          '--no-config-file',
        ]
        const label = displayFormat(outputFormat)
        if (outputFormat === 'pptx' || outputFormat === 'pdf') {
          args.push(`--${outputFormat}`)
          if (browserPath) args.push('--browser-path', browserPath)
        }
        const startedAt = now()
        const result = await run(runtime, args, {
          cwd: directory,
          env: { ...env, ELECTRON_RUN_AS_NODE: '1', NO_COLOR: '1', FORCE_COLOR: '0' },
          timeoutMs: timeoutFor[outputFormat] ?? DEFAULT_TIMEOUTS.html,
        })
        if (result.code !== 0) {
          const detail = sanitizeGitMessage([result.stderr, result.stdout, result.error].filter(Boolean).join('\n'))
          if (result.error === 'timeout') {
            throw new ApiError(504, 'export_timeout', `The ${label} export took too long and was stopped.`, { detail })
          }
          throw new ApiError(422, 'export_failed', `Marp could not export this deck as ${label}.`, { detail })
        }
        try {
          const stat = await fsImpl.stat(temporaryOutput)
          if (!stat.isFile() || stat.size === 0) throw new Error('empty output')
        } catch {
          const detail = sanitizeGitMessage([result.stderr, result.stdout].filter(Boolean).join('\n'))
          throw new ApiError(422, 'export_failed', `Marp reported success but did not write the ${label} file.`, { detail })
        }
        try {
          // Read the temporary output only after a successful conversion, then
          // atomically replace the same-named previous export. If the old file
          // is open in another program (e.g. PowerPoint), rename fails and the
          // previous version remains intact.
          await fsImpl.rename(temporaryOutput, outputPath)
        } catch (error) {
          if (error?.code === 'EPERM' || error?.code === 'EACCES' || error?.code === 'EBUSY') {
            throw new ApiError(409, 'export_replace_failed', `The new ${label} export could not replace ${outputName}. Close the previous version if it is open in another program and try again.`, {
              detail: sanitizeGitMessage(error?.message || String(error)),
            })
          }
          throw error
        }
        const stat = await fsImpl.stat(outputPath)
        let opened = { opened: false, opener: '', application: '', openError: '' }
        if (autoOpen) {
          try {
            const launch = await openFile(outputPath, outputFormat)
            if (launch && launch.opened === false) {
              opened = { opened: false, opener: '', application: '', openError: String(launch.error || 'The export could not be opened automatically.') }
            } else {
              opened = {
                opened: true,
                opener: String(launch?.opener ?? ''),
                application: String(launch?.application ?? ''),
                openError: '',
              }
            }
          } catch (error) {
            opened = { opened: false, opener: '', application: '', openError: sanitizeGitMessage(error?.message || String(error)) }
          }
        }
        return {
          ok: true,
          export: {
            format: outputFormat,
            fileName: outputName,
            path: outputPath,
            relativePath,
            bytes: stat.size,
            durationMs: Math.max(0, now() - startedAt),
            replaced,
            opened: opened.opened,
            opener: opened.opener,
            application: opened.application,
            openError: opened.openError,
            workspaceId: deck.workspaceId,
            workspaceTitle: deck.workspaceTitle,
            deckPath: deck.path,
            deckRelativePath: deck.relativePath,
          },
        }
      } catch (error) {
        if (error instanceof ApiError) throw error
        if (error?.code === 'EACCES' || error?.code === 'EPERM' || error?.code === 'EROFS') {
          throw new ApiError(409, 'export_write_failed', `The ${displayFormat(outputFormat)} file could not be written beside this deck. Check the folder permissions and try again.`, {
            detail: sanitizeGitMessage(error?.message || String(error)),
          })
        }
        throw new ApiError(500, 'export_internal_error', `The ${displayFormat(outputFormat)} export failed.`, {
          detail: sanitizeGitMessage(error?.message || String(error)),
        })
      } finally {
        // Always best-effort remove both unique temporary paths. This also
        // covers a partial temp-input write, Marp exiting 0 with a missing or
        // zero-byte artifact, or a failed replacement.
        await fsImpl.rm(temporaryInput, { force: true }).catch(() => {})
        await fsImpl.rm(temporaryOutput, { force: true }).catch(() => {})
      }
    })
  }

  function dispose() {
    // Exports are short-lived child processes. No persistent browser or
    // watcher is kept, so there is nothing to release while idle.
  }

  return { root, exportDeck, dispose }
}

export { PLUGIN_ROOT as defaultPluginRoot, MAX_CONTENT_BYTES as exportContentLimit }
