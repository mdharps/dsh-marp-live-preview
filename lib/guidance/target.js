import fs from 'node:fs/promises'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expandWorkspaceGlob, matchesAny, slash } from './glob.js'

const execFileAsync = promisify(execFile)

const PATH_TOKEN_EXT = /\.(?:md|markdown|svg|json|html|cjs|mjs|js|ts|py|css|tex|pdf|pptx|png|jpe?g|webp)$/i

function insideRoot(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

/** Strip wrappers that commonly surround a path in a prompt. */
function cleanToken(token) {
  return String(token)
    .trim()
    .replace(/^[`"'“”‘’([{<]+/, '')
    .replace(/[`"'“”‘’)\]}>,.;:!?]+$/, '')
    .replace(/^@/, '')
    .replace(/^file:\/\//i, '')
}

/**
 * Find existing files explicitly named in a prompt (including backticked or
 * quoted paths that contain spaces). Only files inside the workspace count.
 * @param {string} root
 * @param {string} text
 * @param {string[]} attachedPaths
 */
export async function extractPromptPaths(root, text, attachedPaths = []) {
  const normalizedRoot = path.resolve(root)
  const candidates = new Set()
  for (const attached of attachedPaths ?? []) candidates.add(String(attached))
  const source = String(text ?? '')
  // Quoted/backticked paths may include spaces.
  for (const match of source.matchAll(/`([^`\n]{1,300})`|"([^"\n]{1,300})"|'([^'\n]{1,300})'/g)) {
    candidates.add(match[1] ?? match[2] ?? match[3])
  }
  // Bare tokens with known file extensions.
  for (const token of source.split(/[\s,;()<>[\]{}]+/)) {
    const cleaned = cleanToken(token)
    if (cleaned && PATH_TOKEN_EXT.test(cleaned)) candidates.add(cleaned)
  }
  const found = []
  const seen = new Set()
  for (const raw of candidates) {
    let candidate = cleanToken(raw)
    if (!candidate || !PATH_TOKEN_EXT.test(candidate)) continue
    let absolute = path.isAbsolute(candidate) ? path.resolve(candidate) : path.resolve(normalizedRoot, candidate)
    if (!insideRoot(normalizedRoot, absolute)) continue
    let stat
    try { stat = await fs.stat(absolute) } catch { continue }
    if (!stat.isFile()) continue
    const relative = slash(path.relative(normalizedRoot, absolute))
    if (seen.has(relative)) continue
    seen.add(relative)
    found.push({ path: relative, absolute, attached: (attachedPaths ?? []).some((entry) => cleanToken(entry) === cleanToken(raw) || path.resolve(normalizedRoot, cleanToken(entry)) === absolute) })
  }
  return found
}

/**
 * Extract slide numbers from natural-language references such as
 * "slides 5 and 6", "slide 34, 35", "slides 5–7" and "slides 5, 6 and 8".
 * Style-only slides are included because the numbers are rendered numbers,
 * not Markdown section indexes.
 * @param {string} text
 * @returns {number[]}
 */
export function parseSlideReferences(text) {
  const source = String(text ?? '')
  const numbers = []
  const seen = new Set()
  const keyword = /\bslides?\b/gi
  let match
  while ((match = keyword.exec(source)) !== null) {
    let cursor = match.index + match[0].length
    let previous = null
    let first = true
    for (let guard = 0; guard < 30 && cursor < source.length; guard += 1) {
      const tail = source.slice(cursor)
      const sepMatch = /^[\s,;&–—\-]*(?:(?:and|to|through|slide|slides)\b[\s,;&–—\-]*)*/i.exec(tail)
      const sep = sepMatch ? sepMatch[0] : ''
      const numMatch = /^#?(\d+)\b/.exec(tail.slice(sep.length))
      if (!numMatch) break
      if (!first && sep.trim() === '') break
      const value = Number(numMatch[1])
      if (Number.isSafeInteger(value) && value > 0) {
        const range = previous !== null && /(?:[-–—]|\bto\b|\bthrough\b)/i.test(sep)
        if (range && value >= previous) {
          for (let n = previous + 1; n <= value && n <= previous + 100; n += 1) if (!seen.has(n)) { seen.add(n); numbers.push(n) }
        } else if (!seen.has(value)) {
          seen.add(value)
          numbers.push(value)
        }
        previous = value
      }
      cursor += sep.length + numMatch[0].length
      first = false
    }
  }
  return numbers.sort((a, b) => a - b)
}

function shouldResolveRecent(manifest, promptText, slides) {
  const target = manifest.target ?? {}
  const excludePatterns = Array.isArray(target.excludeRecentWhen)
    ? target.excludeRecentWhen
    : ['\\b(?:new|create|build|make|generate)\\b[^.\\n]{0,60}\\b(?:deck|lesson)\\b']
  if (excludePatterns.some((pattern) => new RegExp(pattern, 'i').test(promptText))) return false
  if (slides.length > 0) return true
  const patterns = target.resolveRecentWhen ?? ['\\bslides?\\b', '\\bdeck\\b', '\\blesson\\b']
  if (!patterns.some((pattern) => new RegExp(pattern, 'i').test(promptText))) return false
  return true
}

/**
 * If an attached file's display name uniquely matches a deck basename, use it
 * as the target. Attachments are stored outside the workspace, so matching is
 * by sanitized display name only; ambiguity falls back to other resolution.
 */
async function resolveAttachedDeck(root, manifest, attachmentNames) {
  if (attachmentNames.length === 0) return null
  const target = manifest.target ?? {}
  const globs = target.deckGlobs ?? []
  if (globs.length === 0) return null
  const ignore = target.ignoreGlobs ?? ['renders/**', 'sources/**', '.kilo/**', 'node_modules/**']
  const wanted = new Set(attachmentNames.map((name) => slash(cleanToken(name)).replace(/^\.\/+/, '').toLocaleLowerCase()).filter(Boolean))
  const matches = []
  for (const glob of globs) {
    for (const absolute of await expandWorkspaceGlob(root, glob, ignore)) {
      const relative = slash(path.relative(root, absolute))
      const basename = path.basename(absolute).toLocaleLowerCase()
      if (wanted.has(relative.toLocaleLowerCase()) || wanted.has(basename) || [...wanted].some((name) => name.endsWith(`/${basename}`))) {
        matches.push({ path: relative, absolute })
      }
    }
  }
  return matches.length === 1 ? matches[0] : null
}

async function gitStatusPaths(root) {
  try {
    const { stdout } = await execFileAsync('git', ['-C', root, 'status', '--porcelain=v1', '-z', '--untracked-files=all'], { timeout: 5000, maxBuffer: 2 * 1024 * 1024, windowsHide: true })
    const records = stdout.split('\0')
    const changed = new Set()
    for (let index = 0; index < records.length; index += 1) {
      const record = records[index]
      if (record.length < 4) continue
      const status = record.slice(0, 2)
      const file = slash(record.slice(3))
      changed.add(file)
      if (status.includes('R') || status.includes('C')) index += 1
    }
    return changed
  } catch {
    return new Set()
  }
}

/**
 * Pick the deck the user is most likely editing when the prompt names no deck:
 * a changed lesson deck from git status wins; otherwise the newest matching
 * deck by file timestamp.
 */
export async function resolveRecentDeck(root, manifest) {
  const target = manifest.target ?? {}
  const globs = target.deckGlobs ?? []
  if (globs.length === 0) return null
  const ignore = target.ignoreGlobs ?? ['renders/**', 'sources/**', '.kilo/**', 'node_modules/**']
  const files = new Set()
  for (const glob of globs) for (const absolute of await expandWorkspaceGlob(root, glob, ignore)) files.add(absolute)
  if (files.size === 0) return null
  const dirty = await gitStatusPaths(root)
  const candidates = []
  for (const absolute of files) {
    let stat
    try { stat = await fs.stat(absolute) } catch { continue }
    const relative = slash(path.relative(root, absolute))
    candidates.push({ path: relative, absolute, mtimeMs: stat.mtimeMs, dirty: dirty.has(relative) })
  }
  if (candidates.length === 0) return null
  const dirtyCandidates = candidates.filter((candidate) => candidate.dirty)
  const pool = dirtyCandidates.length > 0 ? dirtyCandidates : candidates
  pool.sort((a, b) => b.mtimeMs - a.mtimeMs || a.path.localeCompare(b.path))
  return pool[0]
}

/** Extract class tokens from the selected-slide blocks printed by deck-context.py. */
export function parseClassesFromContext(text, wanted = []) {
  const classes = new Set()
  const wantedSet = new Set(wanted)
  const source = String(text ?? '')
  const marker = /^===== slide (\d+) =====\s*$/gm
  const blocks = []
  let match
  while ((match = marker.exec(source)) !== null) blocks.push({ number: Number(match[1]), start: marker.lastIndex })
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]
    if (wantedSet.size > 0 && !wantedSet.has(block.number)) continue
    const end = index + 1 < blocks.length ? source.lastIndexOf('=====', blocks[index + 1].start) : source.length
    const body = source.slice(block.start, end > block.start ? end : source.length)
    for (const cls of body.matchAll(/<!--\s*_class:\s*([^>]*?)-->/g)) {
      for (const token of cls[1].trim().split(/\s+/)) if (token) classes.add(token)
    }
  }
  return classes
}

function substituteArgs(template, values) {
  return template.map((part) => String(part).replace(/\{(deck|slides|root|workspace)\}/g, (_, key) => values[key] ?? ''))
}

/**
 * Run the repository-owned target-context command (for example
 * `py tools/deck-context.py <deck> --slides 5,6`) without modifying files.
 */
export async function runTargetContext(root, manifest, deckPath, slides) {
  const target = manifest.target ?? {}
  const template = target.contextCommand
  if (!Array.isArray(template) || template.length === 0) return null
  let args = substituteArgs(template, { deck: deckPath, slides: slides.join(','), root, workspace: root })
  if (slides.length === 0) {
    const next = []
    for (let index = 0; index < args.length; index += 1) {
      if (args[index] === '--slides' || args[index] === '{slides}') { index += args[index] === '--slides' ? 1 : 0; continue }
      if (args[index] === '') continue
      next.push(args[index])
    }
    args = next
  }
  const started = performance.now()
  try {
    const { stdout, stderr } = await execFileAsync(args[0], args.slice(1), {
      cwd: root,
      timeout: Number(target.contextTimeoutMs ?? 8000),
      maxBuffer: 4 * 1024 * 1024,
      encoding: 'utf8',
      windowsHide: true,
      env: process.env,
    })
    return { ok: true, stdout: String(stdout ?? '').replace(/\r\n?/g, '\n'), stderr: String(stderr ?? ''), durationMs: performance.now() - started, command: args }
  } catch (error) {
    return { ok: false, error: error?.message || String(error), stdout: String(error?.stdout ?? ''), stderr: String(error?.stderr ?? ''), durationMs: performance.now() - started, command: args }
  }
}

/**
 * Resolve the deck, selected slides, current classes, and repository-provided
 * target context for a user prompt. Returns `{ target: null }` when no target
 * is applicable; never scans the whole repository for a deck when the prompt
 * is unrelated.
 * @param {{ root:string, manifest:any, promptText:string, attachedPaths?:string[] }} input
 */
export async function resolveTarget({ root, manifest, promptText, attachedPaths = [] }) {
  const explicit = await extractPromptPaths(root, promptText, attachedPaths)
  const targetConfig = manifest.target ?? {}
  const deckGlobs = targetConfig.deckGlobs ?? []
  const attachmentNames = [...new Set((attachedPaths ?? []).map(cleanToken).filter(Boolean))]
  const fileTypes = [...new Set([...explicit.map((entry) => entry.path), ...attachmentNames].map((value) => path.extname(value).toLowerCase()).filter(Boolean))]
  const paths = [...new Set([...explicit.map((entry) => entry.path), ...attachmentNames])]
  const guidanceRoots = (manifest.guidanceRoots ?? ['AGENTS.md', 'context']).map((value) => slash(value).replace(/^\.\//, '').replace(/\/+$/, ''))
  const isGuidancePath = (relative) => guidanceRoots.some((guidanceRoot) => relative === guidanceRoot || relative.startsWith(`${guidanceRoot}/`))
  // Explicit paths win over discovery, even for an ignored scratch copy of a
  // deck outside deckGlobs. Guidance files themselves are not target decks.
  let deck = explicit.find((entry) => deckGlobs.some((glob) => matchesAny(entry.path, [glob]))) ?? null
  if (!deck) {
    deck = explicit.find((entry) => /\.(?:md|markdown)$/i.test(entry.path) && !isGuidancePath(entry.path)) ?? null
  }
  const slides = parseSlideReferences(promptText)
  const maxSlides = Math.max(1, Number(targetConfig.maxSlides ?? 12))
  const selectedSlides = slides.slice(0, maxSlides)
  const slidesTruncated = Math.max(0, slides.length - selectedSlides.length)
  let resolvedBy = deck ? 'explicit' : null
  if (!deck) {
    const attachedDeck = await resolveAttachedDeck(root, manifest, attachmentNames)
    if (attachedDeck) {
      deck = attachedDeck
      resolvedBy = 'attached'
    }
  }
  if (!deck && shouldResolveRecent(manifest, promptText, slides)) {
    const recent = await resolveRecentDeck(root, manifest)
    if (recent) {
      deck = recent
      resolvedBy = 'recent'
    }
  }
  if (!deck) return { target: null, paths, fileTypes, slides, explicit, attached: attachmentNames }
  const command = await runTargetContext(root, manifest, deck.path, selectedSlides)
  const classes = command?.ok ? parseClassesFromContext(command.stdout, selectedSlides) : new Set()
  return {
    target: {
      deck: deck.path,
      slideNumbers: selectedSlides,
      slidesTruncated,
      resolvedBy,
      context: command?.ok ? command.stdout.trim() : '',
      contextOk: Boolean(command?.ok),
      contextError: command && !command.ok ? String(command.error || command.stderr || 'target context command failed') : '',
      command: command?.command ?? null,
      durationMs: command?.durationMs ?? 0,
      classes: [...classes],
    },
    paths,
    fileTypes,
    slides,
    explicit,
    attached: attachmentNames,
  }
}
