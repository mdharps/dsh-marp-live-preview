import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { getSection, selectSourceText } from './markdown.js'
import { estimateTokens } from './tokens.js'

export const DEFAULT_MANIFEST_PATH = 'context/harness-manifest.json'
export const ROLE_SECTIONS = {
  core: 'core',
  recipes: 'recipe',
  onDemand: 'onDemand',
  referenceOnly: 'referenceOnly',
  deprecated: 'deprecated',
}

export class GuidanceManifestError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'GuidanceManifestError'
    this.code = code
  }
}

/** @param {string|object} source */
export function normalizeSource(source) {
  if (typeof source === 'string') return { path: source }
  if (!source || typeof source !== 'object' || typeof source.path !== 'string') {
    throw new GuidanceManifestError('invalid_source', 'Manifest sources must be a path string or an object with a path')
  }
  const sections = source.sections ?? (source.section === undefined ? undefined : [source.section])
  return {
    path: source.path,
    ...(sections === undefined ? {} : { sections: Array.isArray(sections) ? sections : [sections] }),
  }
}

/** @param {string} root @param {string} manifestPath */
export function resolveManifestPath(root, manifestPath = DEFAULT_MANIFEST_PATH) {
  return path.isAbsolute(manifestPath) ? manifestPath : path.resolve(root, manifestPath)
}

function insideRoot(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

/**
 * A small content-addressed cache for compiled guidance. Every load hashes the
 * manifest and every referenced source file, so edits with identical size or
 * coarse mtime still invalidate; an unchanged revision reuses the prior parse.
 */
export class GuidanceCache {
  constructor() {
    this.records = new Map()
    this.hits = 0
    this.misses = 0
  }

  get(key) { return this.records.get(key) }
  set(key, value) { this.records.set(key, value); return value }
  clear() { this.records.clear() }
}

function collectSources(manifest) {
  const entries = []
  const core = manifest.core
  if (core) entries.push({ section: 'core', entry: core })
  for (const section of ['recipes', 'onDemand', 'referenceOnly', 'deprecated']) {
    if (!Array.isArray(manifest[section])) continue
    for (const entry of manifest[section]) entries.push({ section, entry })
  }
  return entries
}

/**
 * Load all manifest-referenced files, compile selected text, and return a
 * content-addressed immutable model. Throws GuidanceManifestError for a
 * missing/invalid manifest or a missing source file.
 * @param {string} workspaceRoot
 * @param {{ manifestPath?: string, cache?: GuidanceCache }} options
 */
export async function loadGuidanceModel(workspaceRoot, { manifestPath = DEFAULT_MANIFEST_PATH, cache = undefined } = {}) {
  const root = path.resolve(workspaceRoot)
  const manifestAbs = resolveManifestPath(root, manifestPath)
  const cacheKey = `${root}\u0000${manifestAbs}`
  let manifestText
  try {
    manifestText = await fs.readFile(manifestAbs, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') throw new GuidanceManifestError('manifest_missing', `No guidance manifest found at ${manifestPath}`)
    throw new GuidanceManifestError('manifest_unreadable', `Could not read guidance manifest ${manifestPath}: ${error?.message || String(error)}`)
  }
  let manifest
  try {
    manifest = JSON.parse(manifestText.replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new GuidanceManifestError('manifest_invalid', `Guidance manifest is not valid JSON: ${error?.message || String(error)}`)
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new GuidanceManifestError('manifest_invalid', 'Guidance manifest must be a JSON object')
  }
  if (manifest.version !== 1) {
    throw new GuidanceManifestError('manifest_version', `Unsupported guidance manifest version ${JSON.stringify(manifest.version)}; expected 1`)
  }
  const rawEntries = collectSources(manifest)
  const fileContents = new Map()
  const fileHashes = new Map()
  for (const { entry } of rawEntries) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.sources) || entry.sources.length === 0) {
      throw new GuidanceManifestError('invalid_entry', `Manifest entry ${JSON.stringify(entry?.id)} must declare at least one source`)
    }
    for (const rawSource of entry.sources) {
      let source
      try { source = normalizeSource(rawSource) } catch (error) {
        throw new GuidanceManifestError('invalid_source', `${entry.id}: ${error.message}`)
      }
      const abs = path.resolve(root, source.path)
      if (!insideRoot(root, abs)) throw new GuidanceManifestError('invalid_source', `${entry.id}: source ${source.path} is outside the workspace`)
      if (fileContents.has(source.path)) continue
      let text
      try {
        text = await fs.readFile(abs, 'utf8')
      } catch (error) {
        throw new GuidanceManifestError('source_missing', `${entry.id}: cannot read source ${source.path}: ${error?.code || error?.message || String(error)}`)
      }
      const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
      fileContents.set(source.path, normalized)
      fileHashes.set(source.path, sha256(normalized))
    }
  }
  const hashLines = [...fileHashes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([file, hash]) => `${file}:${hash}`)
  const revision = sha256(`${manifestText}\n${hashLines.join('\n')}`)
  const cached = cache?.get(cacheKey)
  if (cached && cached.revision === revision) {
    cache.hits += 1
    return cached.model
  }
  if (cache) cache.misses += 1

  const rootMeta = { ...manifest }
  delete rootMeta.core
  delete rootMeta.recipes
  delete rootMeta.onDemand
  delete rootMeta.referenceOnly
  delete rootMeta.deprecated
  Object.freeze(rootMeta)

  const compileEntry = (entry, section) => {
    const inheritRole = ROLE_SECTIONS[section]
    const sources = []
    const parts = []
    for (const rawSource of entry.sources ?? []) {
      const source = normalizeSource(rawSource)
      const fullText = fileContents.get(source.path)
      let text
      try {
        text = selectSourceText(source, fullText)
      } catch (error) {
        throw new GuidanceManifestError('section_missing', `${entry.id}: ${error.message} in ${source.path}`)
      }
      const tokens = estimateTokens(text)
      sources.push({
        path: source.path,
        ...(source.sections ? { sections: [...source.sections] } : {}),
        text,
        hash: fileHashes.get(source.path),
        tokens,
      })
      parts.push(text)
    }
    const text = parts.join('\n\n')
    return {
      ...entry,
      role: entry.role ?? inheritRole,
      sources,
      text,
      tokens: estimateTokens(text),
      maxTokens: Number(entry.maxTokens),
    }
  }

  const core = manifest.core ? compileEntry(manifest.core, 'core') : undefined
  const lists = {}
  for (const section of ['recipes', 'onDemand', 'referenceOnly', 'deprecated']) {
    lists[section] = (manifest[section] ?? []).map((entry) => compileEntry(entry, section))
  }
  const entries = new Map()
  for (const candidate of [core, ...Object.values(lists).flat()].filter(Boolean)) {
    if (entries.has(candidate.id)) throw new GuidanceManifestError('duplicate_id', `Duplicate guidance id ${JSON.stringify(candidate.id)}`)
    entries.set(candidate.id, candidate)
  }
  const model = Object.freeze({
    root,
    manifestPath: manifestAbs,
    revision,
    manifest: Object.freeze(rootMeta),
    core,
    ...lists,
    entries,
    files: fileContents,
    fileHashes,
  })
  cache?.set(cacheKey, { revision, model })
  return model
}

/** Return manifest entries in a stable role order. */
export function allEntries(model) {
  return [model.core, ...model.recipes, ...model.onDemand, ...model.referenceOnly, ...model.deprecated].filter(Boolean)
}

/**
 * Build a guidance result from an explicit entry and optional section. Used by
 * the on-demand tool for both manifest-selected and section-level retrieval.
 * @param {ReturnType<typeof loadGuidanceModel> extends Promise<infer T> ? T : any} model
 * @param {any} entry
 * @param {string|undefined} section
 */
export function loadEntryText(model, entry, section) {
  if (!section) return { text: entry.text, tokens: entry.tokens, sources: entry.sources.map((source) => source.path) }
  const parts = []
  for (const rawSource of entry.sources ?? []) {
    const source = normalizeSource(rawSource)
    const full = model.files.get(source.path)
    if (full === undefined) continue
    try {
      parts.push(getSection(full, section))
    } catch (error) {
      if (!/no section heading matches/.test(error.message)) throw error
    }
  }
  if (parts.length === 0) throw new GuidanceManifestError('section_missing', `No section heading ${JSON.stringify(section)} found in the sources for ${entry.id}`)
  const text = parts.join('\n\n')
  return { text, tokens: estimateTokens(text), sources: entry.sources.map((source) => normalizeSource(source).path) }
}
