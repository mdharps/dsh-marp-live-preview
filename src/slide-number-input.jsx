import { createElement as h, useEffect, useRef, useState } from 'react'
import { normalizeSlideInput, slideNumberText } from '../shared/slide-jump.js'

const SELECT_DELAY_MS = 0

/**
 * Compact editable "N of M" slide-number control for the preview toolbar.
 *
 * Props:
 *   - current:  0-based index of the slide currently shown (MarpPanel activeSlide)
 *   - total:    number of slides in the deck
 *   - onJump:   called with a 0-based target index only when the requested
 *               slide is valid and different from `current`
 *   - ariaLabel / title: accessible name and tooltip for the text input
 *   - prefix: visible word before the editable number (localised "Slide")
 *
 * Typing a number and pressing Enter (or blurring with a valid number) jumps
 * there. Escape or invalid/empty input reverts to the current slide number.
 * Focus stays in the box after Enter/Escape; blur commits without stealing
 * focus back from whatever the person clicked. A visually hidden live status
 * keeps the old static counter's "Slide N of M" announcement for external
 * slide changes; it reuses the panel's existing `.mp-sr-only` utility.
 */
export function SlideNumberInput({ current = 0, total = 0, onJump, ariaLabel, title, prefix = 'Slide' }) {
  const numericTotal = Number(total)
  const count = Number.isSafeInteger(numericTotal) && numericTotal > 0 ? numericTotal : 0
  const currentValue = slideNumberText(current, count)
  const label = ariaLabel || 'Slide number'
  const hint = title || (
    count > 0
      ? `Type a slide number from 1 to ${count} and press Enter to jump`
      : 'No slides to jump to'
  )

  const [draft, setDraft] = useState(currentValue)
  const draftRef = useRef(currentValue)
  const inputRef = useRef(null)
  const focusedRef = useRef(false)
  const dirtyRef = useRef(false)
  const selectTimerRef = useRef(0)

  function updateDraft(value) {
    draftRef.current = value
    setDraft(value)
  }

  // Follow preview scrolling and other external slide changes. A focused box
  // with uncommitted typing keeps its draft; everything else follows `current`.
  useEffect(() => {
    if (!focusedRef.current || !dirtyRef.current) {
      dirtyRef.current = false
      draftRef.current = currentValue
      setDraft(currentValue)
    }
  }, [currentValue])

  useEffect(() => () => window.clearTimeout(selectTimerRef.current), [])

  function selectSoon() {
    window.clearTimeout(selectTimerRef.current)
    selectTimerRef.current = window.setTimeout(() => {
      selectTimerRef.current = 0
      if (focusedRef.current) inputRef.current?.select()
    }, SELECT_DELAY_MS)
  }

  function revert() {
    dirtyRef.current = false
    updateDraft(currentValue)
  }

  function commit(keepFocus) {
    if (count === 0) {
      revert()
      if (keepFocus) selectSoon()
      return
    }

    const result = normalizeSlideInput(draftRef.current, current, count)
    dirtyRef.current = false

    // Invalid/empty/out-of-range text never jumps and always reverts. Without
    // an onJump handler a changed value cannot be applied, so revert too.
    if (!result.valid || (result.changed && typeof onJump !== 'function')) {
      updateDraft(result.value)
      if (keepFocus) selectSoon()
      return
    }

    updateDraft(result.value)
    if (result.changed) onJump(result.index)

    if (keepFocus) {
      // Enter must not leave keyboard users in the editor or on the page.
      if (focusedRef.current && document.activeElement !== inputRef.current) {
        inputRef.current?.focus({ preventScroll: true })
      }
      selectSoon()
    }
  }

  function handleFocus(event) {
    focusedRef.current = true
    dirtyRef.current = false
    updateDraft(currentValue)
    event.currentTarget.select()
  }

  function handleClick(event) {
    // onFocus selected everything, but the click that caused focus collapses
    // the selection after mouseup. Restore select-all for a quick replacement;
    // an intentional drag selection (non-collapsed) is left alone.
    const input = event.currentTarget
    if (input.selectionStart === input.selectionEnd) input.select()
  }

  function handleChange(event) {
    dirtyRef.current = true
    updateDraft(event.target.value)
  }

  function handleBlur() {
    focusedRef.current = false
    commit(false)
  }

  function handleKeyDown(event) {
    if (event.nativeEvent?.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commit(true)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      revert()
      selectSoon()
    }
  }

  return (
    <span className="mp-slide-jump mp-slide-count">
      <span className="mp-slide-jump-label" aria-hidden="true">{prefix}</span>
      <input
        ref={inputRef}
        type="text"
        className="mp-slide-jump-input"
        value={draft}
        inputMode="numeric"
        pattern="[0-9]*"
        enterKeyHint="go"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        disabled={count === 0}
        aria-label={label}
        title={hint}
        onChange={handleChange}
        onFocus={handleFocus}
        onClick={handleClick}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
      <span className="mp-slide-jump-total">{`of ${count}`}</span>
      <span className="mp-sr-only mp-slide-jump-status" role="status" aria-live="polite" aria-atomic="true">{`Slide ${currentValue} of ${count}`}</span>
    </span>
  )
}

export default SlideNumberInput
