import { createHash } from 'node:crypto'
import { Marp } from '@marp-team/marp-core'

/**
 * Incremental Marp renderer.
 *
 * This relies on the token internals of the pinned `@marp-team/marp-core`
 * 4.4.0 / Marpit pipeline:
 *
 * - `render(markdown, { htmlAsArray: true })` arrives at our `renderMarkdown`
 *   override, so Marp Core's own size-theme wrapper still runs and restores
 *   its temporary theme state after each render.
 * - `markdown.parse()` leaves the final, per-slide token arrays in
 *   `lastSlideTokens`. Marp's built-in array renderer renders each array on
 *   its own, so rendering only the arrays whose digest changed produces the
 *   same HTML as rendering the whole deck.
 * - `renderStyle()` is Marp's theme/PostCSS pack step. Its output is a pure
 *   function of the selected theme, the registered theme set, and
 *   `themeSetPackOptions()`; the cache key hashes all of those inputs.
 *
 * Do not upgrade `@marp-team/marp-core` without running
 * `test/incremental-render.test.mjs`. If this contract changes, the caller
 * (`renderForPreview` / `createDeckService.renderDeck`) still has a full-render
 * path for unknown/cached-miss cases, but this class itself expects the pinned
 * API. Every unsafe incremental case is deliberately answered with a complete
 * document rather than a patch.
 */

// KEEP IN SYNC with the token fields Marp Core 4.4's renderer reads. `map` is
// only the source position (line numbers) in markdown-it. Built-in Marp/Marpit
// renderers do not read it for output, so ignoring it avoids re-rendering all
// following slides when a manual edit merely inserts/removes a line earlier in
// the deck. Every other field (including meta, attrs, content, children,
// block, level and hidden) is included; edits that change HTML invalidate the
// digest. Add-ons that consume `token.map` in a renderer would require putting
// it back in the digest.
const NON_RENDER_TOKEN_KEY = 'map'

/** @param {any} token */
function renderTokenProjection(token) {
  if (token === null || typeof token !== 'object') return token
  const out = {}
  for (const key of Object.keys(token)) {
    if (key === NON_RENDER_TOKEN_KEY || key === 'parent') continue
    const value = token[key]
    if (value === undefined) continue
    out[key] = key === 'children' && Array.isArray(value) ? value.map(renderTokenProjection) : value
  }
  return out
}

/**
 * Stable digest of one slide's final token array. Rendered HTML is a pure
 * function of these tokens (plus the fixed engine options and environment).
 * @param {any[]} tokens
 */
export function digestSlideTokens(tokens) {
  return createHash('sha1')
    .update(JSON.stringify(Array.isArray(tokens) ? tokens.map(renderTokenProjection) : tokens))
    .digest('hex')
}

/**
 * Raw HTML `<script>` tags do not execute when a slide is inserted with
 * `innerHTML`/template adoption, unlike a fresh iframe load. Any raw-HTML deck
 * containing one therefore uses the full staged-iframe path. This is a
 * deliberately conservative source test: a false positive only costs speed.
 * @param {string} content
 */
export function hasAuthorScript(content) {
  return typeof content === 'string' && /<script\b/i.test(content)
}

/** @param {unknown} value */
function isUsableSnapshot(value) {
  return value !== null && typeof value === 'object' &&
    Array.isArray(value.slides) &&
    Array.isArray(value.tokenDigests)
}

/**
 * The Marp subclass. One instance is reused per HTML policy (safe / raw) so
 * its theme set and CSS cache stay warm between renders.
 */
export class IncrementalMarp extends Marp {
  #incremental = null
  #cssCache = new Map()
  #cssCacheLimit
  #lastCssKey = null

  /** @param {ConstructorParameters<typeof Marp>[0]} options @param {{cssCacheLimit?: number}} [cacheOptions] */
  constructor(options = {}, { cssCacheLimit = 8 } = {}) {
    super(options)
    this.#cssCacheLimit = Math.max(1, cssCacheLimit)
  }

  /**
   * Render a deck and, when a previous snapshot is supplied, reuse unchanged
   * slide HTML and cached CSS.
   *
   * @param {string} markdown
   * @param {{slides?: string[], tokenDigests?: string[]} | null} [previous]
   */
  renderIncremental(markdown, previous = null) {
    const previousSlides = isUsableSnapshot(previous) ? previous : null
    this.#incremental = {
      previous: previousSlides,
      renderedIndexes: [],
      reused: 0,
      digests: null,
      cssCached: false,
    }
    try {
      const rendered = this.render(markdown, { htmlAsArray: true })
      const context = this.#incremental
      return {
        slides: rendered.html,
        css: rendered.css,
        comments: rendered.comments,
        tokenDigests: context.digests,
        renderedIndexes: context.renderedIndexes,
        reused: context.reused,
        cssCached: context.cssCached,
        cssKey: this.#lastCssKey,
        slideCount: rendered.html.length,
      }
    } finally {
      this.#incremental = null
    }
  }

  renderMarkdown(markdown, env = {}) {
    const tokens = this.markdown.parse(markdown, env)
    if (!env.htmlAsArray) return this.markdown.renderer.render(tokens, this.markdown.options, env)

    const slideTokens = this.lastSlideTokens
    if (!Array.isArray(slideTokens)) {
      // Fail clearly instead of silently returning a non-array HTML string to
      // callers that asked for `htmlAsArray`. This is the main internal API
      // assumption to re-check when upgrading Marp Core.
      throw new Error('Marp Core token internals changed: lastSlideTokens is unavailable. Pin @marp-team/marp-core 4.4.0 or revalidate incremental rendering.')
    }

    const context = this.#incremental
    if (context === null) {
      // Preserve the normal Marp `htmlAsArray` behaviour for any direct caller
      // of the base instance render method.
      return slideTokens.map((slideToken) => this.markdown.renderer.render(slideToken, this.markdown.options, env))
    }

    const digests = slideTokens.map(digestSlideTokens)
    const previous = context.previous && context.previous.slides.length === slideTokens.length
      ? context.previous
      : null
    const html = slideTokens.map((slideToken, index) => {
      if (previous && previous.tokenDigests[index] === digests[index] && typeof previous.slides[index] === 'string') {
        context.reused += 1
        return previous.slides[index]
      }
      context.renderedIndexes.push(index)
      return this.markdown.renderer.render(slideToken, this.markdown.options, env)
    })
    context.digests = digests
    return html
  }

  /**
   * Marp's CSS pack is expensive (PostCSS over the theme + every inline
   * `<style>` block + KaTeX CSS). Cache it by the actual inputs to
   * `themeSet.pack()`. The theme set is included in full because the size
   * plugin temporarily swaps a theme while packing; hashing only the theme
   * name would serve stale CSS for `size:` changes.
   */
  renderStyle(theme) {
    const key = this.#cssKey(theme)
    this.#lastCssKey = key
    const hit = this.#cssCache.get(key)
    if (hit !== undefined) {
      if (this.#incremental) this.#incremental.cssCached = true
      this.#cssCache.delete(key)
      this.#cssCache.set(key, hit)
      return hit
    }
    const css = super.renderStyle(theme)
    this.#cssCache.set(key, css)
    if (this.#cssCache.size > this.#cssCacheLimit) {
      this.#cssCache.delete(this.#cssCache.keys().next().value)
    }
    return css
  }

  /** @param {string | undefined} theme */
  #cssKey(theme) {
    const hash = createHash('sha1')
    const add = (label, value) => {
      hash.update(label)
      hash.update('\0')
      if (typeof value === 'string') hash.update(value)
      else hash.update(JSON.stringify(value) ?? 'undefined')
      hash.update('\0')
    }

    add('themeName', theme ?? '')
    const options = this.themeSetPackOptions()
    for (const key of Object.keys(options).sort()) add(`option:${key}`, options[key])
    add('cssNesting', Boolean(this.themeSet.cssNesting))
    add('defaultTheme', this.themeSet.default?.name ?? null)
    for (const registered of this.themeSet.themes()) {
      add('theme', [
        registered.name,
        registered.css,
        registered.width ?? null,
        registered.height ?? null,
        registered.meta ?? null,
      ])
    }
    return hash.digest('hex')
  }

  /** Escape hatch for tests and future explicit cache invalidation. */
  clearCssCache() {
    this.#cssCache.clear()
  }
}
