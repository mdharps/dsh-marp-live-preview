/**
 * Pure helpers for the editable slide-number jump control.
 *
 * People type 1-based slide numbers ("1" is the first slide). The rest of the
 * preview panel works with 0-based slide indexes, so every successful parse
 * returns both:
 *   - `index`: 0-based target, ready for `goToSlide(index)`
 *   - `value`: canonical 1-based text, ready to put back in the input
 *
 * Out-of-range numbers are rejected, not clamped: jumping to the wrong slide
 * because of a typo (for example 555 instead of 55) is worse than doing
 * nothing and reverting the field. Only surrounding whitespace and leading
 * zeros are tolerated (" 05 " -> slide 5). Decimals, signs, fractions,
 * exponents, internal whitespace and non-digits are rejected.
 */

/** Return a usable slide count, or 0 when there is no deck to jump in. */
function slideCount(total) {
  const count = Number(total)
  return Number.isSafeInteger(count) && count > 0 ? count : 0
}

/**
 * Clamp a possibly stale `current` slide index into the deck.
 * With no slides this is always 0.
 *
 * @param {unknown} current 0-based slide index
 * @param {unknown} total
 * @returns {number} 0-based index in [0, total - 1], or 0 when total is 0
 */
export function clampSlideIndex(current, total) {
  const count = slideCount(total)
  if (count === 0) return 0
  const value = Number(current)
  const index = Number.isFinite(value) ? Math.trunc(value) : 0
  return Math.min(count - 1, Math.max(0, index))
}

/**
 * The 1-based slide number to show for a `current` index.
 * Returns "0" when the deck has no slides.
 *
 * @param {unknown} current 0-based slide index
 * @param {unknown} total
 * @returns {string}
 */
export function slideNumberText(current, total) {
  const count = slideCount(total)
  if (count === 0) return '0'
  return String(clampSlideIndex(current, count) + 1)
}

/**
 * Parse the raw text of the jump input as a 1-based slide number.
 *
 * @param {unknown} raw text from the input (finite numbers are also accepted)
 * @param {unknown} total number of slides in the deck
 * @returns {{
 *   valid: boolean,
 *   index: number | null,
 *   value: string | null,
 *   reason: 'ok' | 'empty' | 'invalid' | 'out-of-range' | 'no-slides'
 * }} `index` is 0-based and `value` is canonical 1-based text; both are null
 *   when the input cannot be committed.
 */
export function parseSlideJump(raw, total) {
  const count = slideCount(total)
  let text = ''
  if (typeof raw === 'string') text = raw
  else if (typeof raw === 'number' && Number.isFinite(raw)) text = String(raw)
  const trimmed = text.trim()

  if (trimmed === '') return { valid: false, index: null, value: null, reason: 'empty' }
  if (!/^[0-9]+$/.test(trimmed)) return { valid: false, index: null, value: null, reason: 'invalid' }

  const number = Number(trimmed)
  if (!Number.isSafeInteger(number)) return { valid: false, index: null, value: null, reason: 'out-of-range' }
  if (count === 0) return { valid: false, index: null, value: null, reason: 'no-slides' }
  if (number < 1 || number > count) return { valid: false, index: null, value: null, reason: 'out-of-range' }

  return { valid: true, index: number - 1, value: String(number), reason: 'ok' }
}

/**
 * Resolve raw input against the current slide for a UI commit.
 *
 * Always returns a safe `value` to display and a safe `index` to fall back to:
 *   - valid input: target `index`, canonical 1-based `value`, and `changed`
 *     tells whether a jump is needed (false means the user is already there)
 *   - invalid/empty/out-of-range input: `valid: false`, `changed: false`,
 *     the clamped current `index`, and the current number as `value`
 *
 * `current` is the 0-based slide index, matching `MarpPanel`'s `activeSlide`.
 *
 * @param {unknown} raw
 * @param {unknown} current 0-based slide index
 * @param {unknown} total
 * @returns {{
 *   valid: boolean,
 *   index: number,
 *   value: string,
 *   changed: boolean,
 *   reason: 'ok' | 'empty' | 'invalid' | 'out-of-range' | 'no-slides'
 * }}
 */
export function normalizeSlideInput(raw, current, total) {
  const parsed = parseSlideJump(raw, total)
  const fallbackIndex = clampSlideIndex(current, total)
  const fallbackValue = slideNumberText(current, total)

  if (!parsed.valid) {
    return { valid: false, index: fallbackIndex, value: fallbackValue, changed: false, reason: parsed.reason }
  }

  return {
    valid: true,
    index: parsed.index,
    value: parsed.value,
    changed: parsed.index !== fallbackIndex,
    reason: 'ok',
  }
}
