import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { DEFAULT_MANIFEST_PATH, GuidanceCache, GuidanceManifestError, allEntries, loadEntryText, loadGuidanceModel } from './manifest.js'
import { buildGuidancePacket } from './packet.js'
import { selectRecipe } from './select.js'
import { resolveTarget } from './target.js'
import { truncateToTokens } from './tokens.js'

/**
 * Orchestrates manifest loading/caching, target resolution, deterministic
 * selection, and packet assembly. It is independent of DSH so the DSH plugin,
 * tests, and benchmark tools can all use the same logic.
 */
export class GuidanceEngine {
  constructor({ manifestPath = DEFAULT_MANIFEST_PATH, cache = new GuidanceCache() } = {}) {
    this.manifestPath = manifestPath
    this.cache = cache
  }

  /** Drop in-memory parsed guidance. Content hashes already invalidate on every load. */
  clearCache() { this.cache.clear() }

  /**
   * Prepare a complete per-turn packet. Missing manifest is a normal no-op for
   * repositories that do not opt in; malformed guidance is reported as an
   * unavailable result instead of leaking partial/stale content.
   */
  async prepare({ workspaceRoot, promptText = '', baselineTexts = [], attachedPaths = [], targetMaxTokens = undefined }) {
    const started = performance.now()
    let model
    const loadStarted = performance.now()
    try {
      model = await loadGuidanceModel(workspaceRoot, { manifestPath: this.manifestPath, cache: this.cache })
    } catch (error) {
      if (error instanceof GuidanceManifestError) return { available: false, reason: error.code, error: error.message }
      return { available: false, reason: 'load_failed', error: error?.message || String(error) }
    }
    const loadMs = performance.now() - loadStarted
    let resolved
    const targetStarted = performance.now()
    try {
      resolved = await resolveTarget({ root: model.root, manifest: model.manifest, promptText, attachedPaths })
    } catch (error) {
      resolved = { target: null, paths: [], fileTypes: [], slides: [], explicit: [], error: error?.message || String(error) }
    }
    const targetMs = performance.now() - targetStarted
    const attached = [...new Set([
      ...(resolved.attached ?? []),
      ...(resolved.explicit ?? []).filter((entry) => entry.attached).map((entry) => entry.path),
    ])]
    const selectStarted = performance.now()
    const selection = selectRecipe(model, {
      promptText,
      classes: resolved.target?.classes ?? [],
      fileTypes: resolved.fileTypes ?? [],
      paths: [...(resolved.paths ?? []), ...(resolved.target?.deck ? [resolved.target.deck] : [])],
      attachedPaths: attached,
    })
    const selectionMs = performance.now() - selectStarted
    const packetStarted = performance.now()
    const packet = buildGuidancePacket({
      model,
      selection,
      target: resolved.target,
      baselineTexts,
      verification: model.manifest.verification,
      targetMaxTokens,
    })
    const packetMs = performance.now() - packetStarted
    return {
      available: true,
      model,
      revision: model.revision,
      ...packet,
      timings: {
        loadMs: Math.round(loadMs * 100) / 100,
        targetMs: Math.round(targetMs * 100) / 100,
        selectionMs: Math.round(selectionMs * 100) / 100,
        packetMs: Math.round(packetMs * 100) / 100,
        totalMs: Math.round((performance.now() - started) * 100) / 100,
      },
      selection: { ...selection, recipeSources: selection.recipeId ? (model.entries.get(selection.recipeId)?.sources ?? []).map((source) => source.path) : [] },
      targetDetails: resolved.target,
      paths: resolved.paths ?? [],
      fileTypes: resolved.fileTypes ?? [],
      attachedPaths: attached,
    }
  }

  /** Read one manifest entry (optionally one heading) for the on-demand tool. */
  async loadById({ workspaceRoot, id, section }) {
    let model
    try {
      model = await loadGuidanceModel(workspaceRoot, { manifestPath: this.manifestPath, cache: this.cache })
    } catch (error) {
      return { ok: false, code: error?.code || 'load_failed', message: error?.message || String(error) }
    }
    if (!id || id === 'list') {
      return {
        ok: true,
        telemetryFile: model.manifest.telemetry?.file ?? null,
        available: allEntries(model).filter((entry) => entry.role !== 'deprecated').map((entry) => ({ id: entry.id, title: entry.title, role: entry.role, tokens: entry.tokens, maxTokens: entry.maxTokens, ...(entry.description ? { description: entry.description } : {}) })),
      }
    }
    const entry = model.entries.get(String(id))
    if (!entry) return { ok: false, code: 'not_found', telemetryFile: model.manifest.telemetry?.file ?? null, message: `No guidance entry with id ${JSON.stringify(id)}. Call guidance_load without id to list available entries.` }
    if (entry.role === 'deprecated') return { ok: false, code: 'deprecated', telemetryFile: model.manifest.telemetry?.file ?? null, message: `Guidance entry ${entry.id} is deprecated (${entry.deprecationReason ?? 'superseded'}) and is not loaded automatically or on demand.` }
    let loaded
    try {
      loaded = loadEntryText(model, entry, section || undefined)
    } catch (error) {
      if (error instanceof GuidanceManifestError) return { ok: false, code: error.code, message: error.message }
      return { ok: false, code: 'load_failed', message: error?.message || String(error) }
    }
    const fitted = truncateToTokens(loaded.text, entry.maxTokens)
    return {
      ok: true,
      id: entry.id,
      title: entry.title,
      role: entry.role,
      sources: loaded.sources.map((source) => path.relative(model.root, path.resolve(model.root, source)).split(path.sep).join('/')),
      text: fitted.text,
      tokens: fitted.tokens,
      maxTokens: entry.maxTokens,
      truncated: fitted.truncated,
      requestedSection: section || null,
      telemetryFile: model.manifest.telemetry?.file ?? null,
    }
  }
}
