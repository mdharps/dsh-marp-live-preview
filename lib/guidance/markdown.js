/**
 * Small Markdown section indexer. A section starts at a heading and includes
 * every following line until the next heading of the same or a higher level.
 * That lets the manifest select a long reference by heading without copying
 * its text into harness code.
 */

/** @param {string} value */
export function normalizeHeading(value) {
  return String(value ?? '')
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase()
}

/**
 * @param {string} text
 * @returns {{ level:number, title:string, body:string, startLine:number, endLine:number }[]}
 */
export function parseSections(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)
  const headings = []
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(lines[index])
    if (match) headings.push({ index, level: match[1].length, title: match[2].trim() })
  }
  return headings.map((heading, position) => {
    let end = lines.length
    for (let next = position + 1; next < headings.length; next += 1) {
      if (headings[next].level <= heading.level) {
        end = headings[next].index
        break
      }
    }
    return {
      level: heading.level,
      title: heading.title,
      body: lines.slice(heading.index, end).join('\n').replace(/\s+$/, ''),
      startLine: heading.index + 1,
      endLine: end,
    }
  })
}

/**
 * Return the section(s) whose heading matches `title`. Raises a descriptive
 * error for a missing or ambiguous heading; callers surface that to authors
 * (validation) or as no selection (runtime reads through validation first).
 * @param {string} text
 * @param {string} title
 * @returns {string}
 */
export function getSection(text, title) {
  const wanted = normalizeHeading(title)
  const matches = parseSections(text).filter((section) => normalizeHeading(section.title) === wanted)
  if (matches.length === 0) throw new Error(`no section heading matches ${JSON.stringify(title)}`)
  if (matches.length > 1) throw new Error(`section heading ${JSON.stringify(title)} is ambiguous (${matches.length} matches); rename it or select different headings`)
  return matches[0].body
}

/**
 * Resolve a manifest source selector. A string selects the whole file; an
 * object with path and optional sections/section selects one or more sections.
 * @param {{ path:string, sections?:string[], section?:string }} source
 * @param {string} content
 * @returns {string}
 */
export function selectSourceText(source, content) {
  const text = String(content ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const titles = source.sections ?? (source.section === undefined ? null : [source.section])
  if (!titles || titles.length === 0) return text.replace(/\s+$/, '')
  return titles.map((title) => getSection(text, title)).join('\n\n')
}
