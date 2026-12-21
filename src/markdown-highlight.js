// A lightweight, deterministic Markdown lexer. It splits only source text; it
// never turns deck content into arbitrary HTML. The editor paints these spans
// in a transparent-input overlay so selection, IME, undo, and accessibility
// remain those of a native textarea.
const TOKENS = new Set([
  'keywords', 'strings', 'numbers', 'comments', 'types', 'classes', 'functions',
  'variables', 'operators', 'regexp', 'tags', 'strings.quoted', 'operators.math',
  'operators.latex', 'declarations', 'selectors',
])

/** Scope names follow a compact VS Code Dark+ / Light+ mapping. */
export const HIGHLIGHT_THEMES = {
  light: {
    plain: '#1f1f1f', comment: '#008000', heading: '#0000ff', link: '#af00db',
    markup: '#795e26', keyword: '#0000ff', type: '#267f99', variable: '#001080',
    math: '#098658', tag: '#800000', attribute: '#e50000', string: '#a31515',
    number: '#098658', cssProperty: '#0451a5', cssValue: '#a31515', gutter: '#6e7681',
    activeGutter: '#1f1f1f', selection: '#add6ff',
  },
  dark: {
    plain: '#d4d4d4', comment: '#6a9955', heading: '#569cd6', link: '#c586c0',
    markup: '#dcdcaa', keyword: '#569cd6', type: '#4ec9b0', variable: '#9cdcfe',
    math: '#b5cea8', tag: '#569cd6', attribute: '#9cdcfe', string: '#ce9178',
    number: '#b5cea8', cssProperty: '#9cdcfe', cssValue: '#ce9178', gutter: '#6e7681',
    activeGutter: '#d4d4d4', selection: '#264f78',
  },
}

/**
 * @param {string} text
 * @returns {{start:number,end:number,kind:keyof (typeof HIGHLIGHT_THEMES)['dark']}[]}
 */
export function tokenizeMarkdown(text) {
  const tokens = []
  const push = (start, end, kind) => { if (end > start) tokens.push({ start, end, kind }) }
  let pos = 0
  let inStyle = false
  let cssComment = false
  let inComment = false
  let inFence = null
  let inLatex = false
  while (pos < text.length) {
    const lineStart = pos
    let lineEnd = text.indexOf('\n', pos)
    if (lineEnd < 0) lineEnd = text.length
    const line = text.slice(lineStart, lineEnd)
    // Frontmatter is YAML until its closing marker.
    if (pos === 0 && /^---\s*$/.test(line)) {
      push(lineStart, lineEnd, 'comment')
      pos = Math.min(lineEnd + 1, text.length)
      while (pos < text.length) {
        let closing = text.indexOf('\n', pos)
        if (closing < 0) closing = text.length
        const yamlLine = text.slice(pos, closing)
        if (/^---\s*$/.test(yamlLine)) {
          push(pos, closing, 'comment')
          pos = Math.min(closing + 1, text.length)
          break
        }
        for (const match of yamlLine.matchAll(/(^|\s)([A-Za-z_][\w-]*)(:)|("[^"\n]*"|'[^'\n]*')|(\b(?:true|false)\b)|(\b[0-9.]+\b)/g)) {
          const start = pos + match.index
          for (const kind of ['cssProperty', 'string', 'keyword', 'number']) {
            const value = match[kind === 'cssProperty' ? 2 : kind === 'string' ? 4 : kind === 'keyword' ? 5 : 6]
            if (value) push(start + match[0].indexOf(value), start + match[0].indexOf(value) + value.length, kind)
          }
        }
        pos = Math.min(closing + 1, text.length)
      }
    }
    if (pos === 0) break
    break
  }
  const addInline = (from, to) => {
    // Inline tokens, links, code spans, TeX, strong/emphasis. Match non-overlap
    // enough for readable edits; Markdown in a code span stays literal.
    const methods = /`([^`\n]+)`|\$\$([^$\n]+)\$\$|\$([^$\n]+)\$|!?\[([^\]\n]+)\]\(([^)\n]*)\)|(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g
    for (const m of text.slice(from, to).matchAll(methods)) {
      const start = from + m.index
      if (m[1]) {
        push(start, start + 1, 'tag')
        push(start + 1, start + m[0].length - 1, 'markup')
        push(start + m[0].length - 1, start + m[0].length, 'tag')
      } else if (m[2] || m[3]) {
        push(start, start + m[0].length, 'math')
      } else if (m[4] !== undefined) {
        const labelEnd = start + m[0].indexOf(']')
        push(start, labelEnd, 'markup')
        push(labelEnd, start + m[0].length, 'link')
      } else if (m[6]) {
        push(start, start + (m[0].startsWith('**') || m[0].startsWith('__') ? 2 : 1), 'tag')
        push(start + 2, start + m[0].length - 2, 'markup')
        push(start + m[0].length - 2, start + m[0].length, 'tag')
      }
    }
  }
  while (pos < text.length) {
    let end = text.indexOf('\n', pos)
    if (end < 0) end = text.length
    const line = text.slice(pos, end)
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (inFence !== null) {
      push(pos, end, 'string')
      if (fence && fence[1][0] === inFence[0] && fence[1].length >= inFence.length) inFence = null
      pos = Math.min(end + 1, text.length)
      continue
    }
    if (fence) {
      push(pos, end, 'keyword')
      inFence = fence[1]
      pos = Math.min(end + 1, text.length)
      continue
    }
    if (/^(?:---|___|\*\*\*)\s*$/.test(line)) {
      push(pos, end, 'keyword')
      pos = Math.min(end + 1, text.length)
      continue
    }
    const heading = /^ {0,3}#{1,6}(?:\s|$)/.exec(line)
    if (heading) {
      push(pos, pos + heading[0].length, 'keyword')
      push(pos + heading[0].length, end, 'heading')
    }
    if (/^\s*<style\b/i.test(line)) inStyle = true
    if (inStyle) {
      let i = 0
      while (i < line.length) {
        if (cssComment) {
          const close = line.indexOf('*/', i)
          const finish = close < 0 ? line.length : close + 2
          push(pos + i, pos + finish, 'comment')
          i = finish
          if (close >= 0) cssComment = false
        } else {
          const start = line.indexOf('/*', i)
          const textEnd = start < 0 ? line.length : start
          const css = line.slice(i, textEnd)
          for (const m of css.matchAll(/([A-Za-z-][\w-]*)(\s*:\s*)([^;{}]+)/g)) {
            const at = pos + i + m.index
            if (m[1]) {
              push(at, at + m[1].length, 'cssProperty')
              push(at + m[0].length - m[3].length, at + m[0].length, 'cssValue')
            }
          }
          if (start >= 0) { push(pos + start, pos + start + 2, 'comment'); i = start + 2; cssComment = true } else break
        }
      }
      if (/<\/style\s*>/i.test(line)) inStyle = false
      pos = Math.min(end + 1, text.length)
      continue
    }
    const htmlComment = line.startsWith('<!--')
    const continuedComment = htmlComment || inComment
    if (continuedComment) {
      push(pos, end, 'comment')
      if (line.includes('-->')) inComment = false
    }
    else {
      const quote = /^\s*(>\s*)+/.exec(line)
      if (quote) push(pos, pos + quote[0].length, 'keyword')
      if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
        const m = /^\s*(?:[-*+]|\d+[.)])\s+/.exec(line)
        push(pos, pos + m[0].length, 'keyword')
      }
      if (!heading && !continuedComment) addInline(pos, end)
      // Markdown tables and HTML use different colours, but never alter text.
      if (/^\s*<!--/.test(line) || /^\s*<[^>\n]+>/.test(line)) {
        for (const m of line.matchAll(/<\/?[a-zA-Z][\w-]*|(?<=\s)[\w-]+(?==)|>/g)) push(pos + m.index, pos + m.index + m[0].length, m[0] === '>' ? 'tag' : 'tag')
      }
    }
    if (htmlComment && !line.includes('-->')) inComment = true
    pos = Math.min(end + 1, text.length)
  }
  return tokens
}

export function tokenColor(kind, palette) {
  return palette[kind] ?? palette.plain
}
