/**
 * Slide-boundary helpers shared by the Host and the browser bundle.
 *
 * The preview follows the same simple rule Marp uses for slide breaks: a
 * Markdown thematic break written as `---`, except inside fenced code,
 * <style>/<script> blocks, or the leading YAML frontmatter. The functions
 * intentionally do not try to replace Marp's parser. They only map editor
 * lines to the rendered slides so the UI can follow the writer.
 */

/** @param {string} text */
export function splitLines(text) {
  return text.replace(/\r\n?/g, '\n').split('\n')
}

/** @param {string} line */
function fenceMarker(line) {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line)
  return match === null ? null : match[1]
}

/** @param {string} line */
function isSeparator(line) {
  return /^ {0,3}---[ \t]*$/.test(line)
}

/** @param {string[]} lines */
function frontmatterEndLine(lines) {
  if (lines.length === 0 || !/^\uFEFF?---[ \t]*$/.test(lines[0])) return -1
  for (let index = 1; index < lines.length; index += 1) {
    if (/^---[ \t]*$/.test(lines[index])) return index
  }
  return -1
}

/**
 * Locate slide source ranges using zero-based, inclusive line indexes.
 * The leading frontmatter belongs to the first range so a cursor in metadata
 * still targets the first slide.
 * @param {string} text
 * @returns {{start:number,end:number}[]}
 */
export function slideRanges(text) {
  const lines = splitLines(text)
  const frontmatterEnd = frontmatterEndLine(lines)

  /** @type {{start:number,end:number}[]} */
  const ranges = []
  let start = 0
  /** @type {string | null} */
  let fence = null
  /** @type {string | null} */
  let rawTag = null
  let inHtmlComment = false

  for (let index = 0; index < lines.length; index += 1) {
    if (index <= frontmatterEnd) continue
    const line = lines[index]

    if (fence !== null) {
      const marker = fenceMarker(line)
      if (marker !== null && marker[0] === fence[0] && marker.length >= fence.length) fence = null
      continue
    }

    if (rawTag !== null) {
      if (new RegExp(`</${rawTag}\\s*>`, 'i').test(line)) rawTag = null
      continue
    }

    if (inHtmlComment) {
      if (line.includes('-->')) inHtmlComment = false
      continue
    }

    const marker = fenceMarker(line)
    if (marker !== null) {
      fence = marker
      continue
    }

    const raw = /^ {0,3}<(style|script)\b/i.exec(line)
    if (raw !== null) {
      const tag = raw[1].toLowerCase()
      if (!new RegExp(`</${tag}\\s*>`, 'i').test(line)) rawTag = tag
      continue
    }

    // Marp keeps plain HTML comments as presenter notes and directives. A
    // multi-line note is common on lessons; a `---` line inside it is text,
    // not a slide break. Track comment state before looking for separators.
    let searchFrom = 0
    let opensUnclosedComment = false
    while (true) {
      const open = line.indexOf('<!--', searchFrom)
      if (open < 0) break
      const close = line.indexOf('-->', open + 4)
      if (close < 0) {
        opensUnclosedComment = true
        break
      }
      searchFrom = close + 3
    }
    if (opensUnclosedComment) {
      inHtmlComment = true
      continue
    }

    if (isSeparator(line) && index > start) {
      ranges.push({ start, end: index - 1 })
      start = index + 1
    }
  }

  if (start < lines.length) ranges.push({ start, end: lines.length - 1 })
  if (ranges.length === 0) ranges.push({ start: 0, end: Math.max(0, lines.length - 1) })
  return ranges
}

/**
 * @param {{start:number,end:number}[]} ranges
 * @param {number} line
 */
export function slideIndexForLine(ranges, line) {
  if (ranges.length === 0) return 0
  for (let index = 0; index < ranges.length; index += 1) {
    const range = ranges[index]
    if (line >= range.start && line <= range.end) return index
    if (line < range.start) return Math.max(0, index - 1)
  }
  return ranges.length - 1
}

/**
 * @param {string} text
 * @param {number} offset
 */
export function lineColumnAtOffset(text, offset) {
  const safeOffset = Math.max(0, Math.min(offset, text.length))
  let line = 0
  let lineStart = 0
  for (let index = 0; index < safeOffset; index += 1) {
    if (text.charCodeAt(index) === 10) {
      line += 1
      lineStart = index + 1
    }
  }
  return { line, column: safeOffset - lineStart }
}

/**
 * @param {string} text
 * @param {number} line
 * @param {number} [column]
 */
export function offsetForLineColumn(text, line, column = 0) {
  let offset = 0
  let current = 0
  while (current < line && offset < text.length) {
    const next = text.indexOf('\n', offset)
    if (next < 0) break
    offset = next + 1
    current += 1
  }
  const endOfLine = text.indexOf('\n', offset)
  const lineEnd = endOfLine < 0 ? text.length : endOfLine
  return Math.min(offset + Math.max(0, column), lineEnd)
}

/** @param {string} value */
function fnv1a(value) {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/**
 * Short, stable change fingerprints for persisted "last edited slide" state.
 * This is a change detector for the UI, not a security checksum.
 * @param {string} text
 */
export function slideFingerprints(text) {
  const lines = splitLines(text)
  const ranges = slideRanges(text)
  return ranges.map((range) => {
    const body = lines.slice(range.start, range.end + 1).join('\n')
    return `${fnv1a(body)}:${body.length}`
  })
}

/**
 * Return the first slide that differs between two fingerprint lists.
 * When slides were removed, the surviving neighbour is returned.
 * @param {readonly string[] | undefined} before
 * @param {readonly string[]} after
 */
export function firstChangedSlide(before, after) {
  if (before === undefined) return -1
  const length = Math.max(before.length, after.length)
  for (let index = 0; index < length; index += 1) {
    if (before[index] !== after[index]) return Math.min(index, Math.max(0, after.length - 1))
  }
  return -1
}

/**
 * Find the first non-blank line in a slide, falling back to its first line.
 * @param {string} text
 * @param {number} slideIndex
 */
export function firstContentLineForSlide(text, slideIndex) {
  const lines = splitLines(text)
  const ranges = slideRanges(text)
  const range = ranges[Math.max(0, Math.min(slideIndex, ranges.length - 1))]
  if (range === undefined) return 0
  const start = slideIndex === 0
    ? Math.max(range.start, frontmatterEndLine(lines) + 1)
    : range.start
  for (let line = Math.min(start, range.end); line <= range.end; line += 1) {
    if (lines[line]?.trim() !== '') return line
  }
  return range.start
}

/**
 * True only for Markdown carrying the Marp frontmatter flag.
 * @param {string} text
 */
export function isMarpMarkdown(text) {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  if (frontmatter === null) return false
  return /^[ \t]*marp[ \t]*:[ \t]*(?:true|["']true["'])[ \t]*(?:#.*)?$/im.test(frontmatter[1])
}

/**
 * Raw HTML is opt-in per deck (`html: true`) for safe previews.
 * @param {string} text
 */
export function allowsRawHtml(text) {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  if (frontmatter === null) return false
  return /^[ \t]*html[ \t]*:[ \t]*(?:true|["']true["'])[ \t]*(?:#.*)?$/im.test(frontmatter[1])
}

/**
 * Apply an editor Tab/Shift+Tab indentation edit. Multi-line selections indent
 * every touched line; a collapsed Tab inserts two spaces. The returned start
 * and end are the adjusted selection offsets.
 * @param {string} value
 * @param {number} start
 * @param {number} end
 * @param {boolean} outdent
 */
export function indentEdit(value, start, end, outdent = false) {
  if (!outdent && !value.slice(start, end).includes('\n')) {
    return {
      value: `${value.slice(0, start)}  ${value.slice(end)}`,
      start: start + 2,
      end: start + 2,
      changed: true,
    }
  }

  const firstLineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  // A newline at the edge of a selection closes the last selected line; it
  // does not add another line to indent.
  const effectiveEnd = end > start && value[end - 1] === '\n' ? end - 1 : end
  let lastLineEnd = value.indexOf('\n', effectiveEnd)
  if (lastLineEnd < 0) lastLineEnd = value.length
  const lines = value.slice(firstLineStart, lastLineEnd).split('\n')
  let removedFirst = 0
  let removedTotal = 0
  const changedLines = lines.map((line, index) => {
    if (!outdent) return `  ${line}`
    const match = /^ {1,2}/.exec(line)
    const removed = match ? match[0].length : 0
    if (index === 0) removedFirst = removed
    removedTotal += removed
    return line.slice(removed)
  })
  if (outdent && removedTotal === 0) return { value, start, end, changed: false }

  const next = value.slice(0, firstLineStart) + changedLines.join('\n') + value.slice(lastLineEnd)
  if (outdent) {
    const nextStart = Math.max(firstLineStart, start - removedFirst)
    return {
      value: next,
      start: nextStart,
      end: Math.max(nextStart, Math.min(next.length, end - removedTotal)),
      changed: true,
    }
  }
  return {
    value: next,
    start: start + 2,
    end: end + changedLines.length * 2,
    changed: true,
  }
}
