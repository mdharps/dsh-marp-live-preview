import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

/** The same project-instruction candidates DSH's agent-instructions loader reads. */
export const GUIDANCE_FILE_CANDIDATES = ['AGENTS.md', 'CLAUDE.md', 'AGENTS.local.md', 'CLAUDE.local.md']

/** A source file larger than this is not rendered by DSH's loader either. */
export const MAX_GUIDANCE_SOURCE_BYTES = 1024 * 1024

async function hasGitMarker(directory) {
  try {
    const stat = await fs.stat(path.join(directory, '.git'))
    return stat.isDirectory() || stat.isFile()
  } catch {
    return false
  }
}

/**
 * Find the nearest ancestor carrying a `.git` marker. Without one, DSH treats
 * the current working directory as the project root, so this does too.
 * @param {string} workspacePath
 * @returns {Promise<string>}
 */
export async function findProjectRoot(workspacePath) {
  const start = path.resolve(workspacePath)
  let current = start
  while (true) {
    if (await hasGitMarker(current)) return current
    const parent = path.dirname(current)
    if (parent === current) return start
    current = parent
  }
}

/**
 * Describe the workspace guidance without changing it or calling a model.
 *
 * The candidate order matches DSH's built-in agent-instructions loader: for
 * each directory from the project root down to the workspace, the base files
 * first and the local overlays after. Exact duplicates (after trimming) are
 * collapsed, the same way that loader dedupes them. This is a read-only probe
 * for the chat panel; the Host's own instruction loader still owns delivery.
 *
 * @param {string} workspacePath
 * @returns {Promise<{workspace:string, projectRoot:string, files:Array<{name:string,path:string,relativePath:string,bytes:number}>, totalBytes:number, hash:string}>}
 */
export async function probeGuidance(workspacePath) {
  const workspace = path.resolve(workspacePath)
  const projectRoot = await findProjectRoot(workspace)
  const directories = []
  let current = workspace
  while (true) {
    directories.push(current)
    if (current === projectRoot) break
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  directories.reverse()

  const files = []
  const seen = new Set()
  const digest = createHash('sha256')
  let totalBytes = 0
  for (const directory of directories) {
    for (const name of GUIDANCE_FILE_CANDIDATES) {
      const file = path.join(directory, name)
      let stat
      try {
        stat = await fs.stat(file)
      } catch {
        continue
      }
      if (!stat.isFile() || stat.size > MAX_GUIDANCE_SOURCE_BYTES) continue
      let content
      try {
        content = await fs.readFile(file)
      } catch {
        continue
      }
      const trimmed = content.toString('utf8').trim()
      if (seen.has(trimmed)) continue
      seen.add(trimmed)
      const relativePath = path.relative(projectRoot, file).split(path.sep).join('/')
      files.push({ name, path: file, relativePath, bytes: content.length })
      totalBytes += content.length
      digest.update(relativePath).update('\0').update(String(content.length)).update('\0').update(content).update('\0')
    }
  }
  return {
    workspace,
    projectRoot,
    files,
    totalBytes,
    hash: digest.digest('hex').slice(0, 16),
  }
}
