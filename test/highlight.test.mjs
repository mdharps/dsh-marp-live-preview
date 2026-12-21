import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { HIGHLIGHT_THEMES, tokenColor, tokenizeMarkdown } from '../src/markdown-highlight.js'

/**
 * Mirrors the production renderer’s overlap guard: it paints the first token
 * at each position and plain text for every gap. Every source character must
 * be accounted for or omitted.
 */
function visibleRuns(source) {
  const runs = []
  let cursor = 0
  for (const token of tokenizeMarkdown(source)) {
    if (token.start < cursor) continue
    if (token.start > cursor) runs.push(['plain', source.slice(cursor, token.start)])
    runs.push([token.kind, source.slice(token.start, token.end)])
    cursor = token.end
  }
  if (cursor < source.length) runs.push(['plain', source.slice(cursor)])
  return runs
}

test('Markdown highlighting is frontmatter-bound, ordered and lossless', () => {
  const source = [
    '---',
    'marp: true',
    'theme: default',
    '---',
    '',
    '# A heading',
    '',
    'Inline **bold** and `code` and [a link](https://example.test).',
    '',
    '<style>',
    '.card { color: #F6F1E8; background: var(--surface); }',
    '</style>',
    '',
    '---',
    '',
    '```md',
    '# not a heading',
    '```',
    '',
  ].join('\n')
  const tokens = tokenizeMarkdown(source)
  assert.ok(tokens.length > 10)
  let end = 0
  for (const token of tokens) {
    assert.equal(Number.isInteger(token.start) && Number.isInteger(token.end), true)
    assert.ok(token.start >= end, `tokens overlap at ${token.start} < ${end}`)
    assert.ok(token.end <= source.length)
    assert.ok(token.end > token.start)
    end = token.end
  }
  assert.equal(visibleRuns(source).map(([, value]) => value).join(''), source)
  const frontmatterEnd = source.indexOf('\n---\n')
  assert.equal(tokens.some((token) => token.kind === 'cssProperty' && token.start > frontmatterEnd), true)
  const commentsAfterFrontmatter = tokens.filter((token) => token.kind === 'comment' && token.start >= frontmatterEnd)
  assert.equal(commentsAfterFrontmatter.map((token) => source.slice(token.start, token.end)).join(''), '---')
  assert.equal(tokens.some((token) => token.kind === 'heading' && source.slice(token.start, token.end).includes('A heading')), true)
  assert.equal(tokens.some((token) => token.kind === 'string' && source.slice(token.start, token.end).includes('# not a heading')), true)
  assert.equal(tokens.some((token) => source.slice(token.start, token.end).trim() === '# not a heading' && token.kind === 'keyword'), false)
})

test('empty text and malformed or unclosed blocks never break the highlighter', () => {
  for (const input of ['', '\u0000', '---\nmarp: true', '<style>\nbody { color:', '```md\nconst a = 1', '$x', '<!-- never closed', '---\nkey: "value\n---']) {
    const tokens = tokenizeMarkdown(input)
    assert.equal(tokens.every((token) => token.start >= 0 && token.end <= input.length && token.end > token.start), true)
    assert.equal(visibleRuns(input).map(([, value]) => value).join(''), input)
  }
})

test('VS Code default code palettes adapt to the host light/dark theme', () => {
  assert.equal(HIGHLIGHT_THEMES.dark.plain, '#d4d4d4')
  assert.equal(HIGHLIGHT_THEMES.dark.comment, '#6a9955')
  assert.equal(HIGHLIGHT_THEMES.dark.keyword, '#569cd6')
  assert.equal(HIGHLIGHT_THEMES.light.plain, '#1f1f1f')
  assert.equal(HIGHLIGHT_THEMES.light.comment, '#008000')
  assert.equal(HIGHLIGHT_THEMES.light.keyword, '#0000ff')
  assert.notEqual(tokenColor('string', HIGHLIGHT_THEMES.dark), tokenColor('string', HIGHLIGHT_THEMES.light))
  assert.equal(tokenColor('not-a-token', HIGHLIGHT_THEMES.light), HIGHLIGHT_THEMES.light.plain)
})

test('the real synthetic lesson lexes every line without overlaps', async () => {
  const root = process.cwd()
  const temp = await mkdtemp(path.join(os.tmpdir(), 'marp-highlight-'))
  try {
    const fixture = path.join(root, 'stress/workspace/lessons/probe-strand/probe-series/01-first-steps/01-first-steps.md')
    const source = await readFile(fixture, 'utf8')
    const tokens = tokenizeMarkdown(source)
    let end = 0
    for (const token of tokens) {
      assert.ok(token.start >= end, `ordered token: ${token.start} >= ${end}`)
      end = token.end
      assert.ok(token.start >= 0 && token.end <= source.length)
    }
    assert.equal(visibleRuns(source).map(([, value]) => value).join(''), source)
    assert.equal(tokens.some((token) => token.kind === 'math'), true)
    assert.equal(tokens.some((token) => token.kind === 'cssProperty'), true)
    assert.equal(tokens.some((token) => token.kind === 'comment'), true)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})
