import test from 'node:test'
import assert from 'node:assert/strict'
import {
  firstChangedSlide,
  firstContentLineForSlide,
  isMarpMarkdown,
  indentEdit,
  lineColumnAtOffset,
  offsetForLineColumn,
  slideFingerprints,
  slideIndexForLine,
  slideRanges,
  splitLines,
} from '../shared/slides.js'

const deck = [
  '---',
  'marp: true',
  'theme: default',
  '---',
  '',
  '# One',
  '---',
  '# Two',
  '```markdown',
  '---',
  '```',
  '---',
  '# Three',
  '',
].join('\n')

test('slideRanges ignores frontmatter and separators inside fenced code', () => {
  assert.deepEqual(slideRanges(deck), [
    { start: 0, end: 5 },
    { start: 7, end: 10 },
    { start: 12, end: 13 },
  ])
})

test('slideIndexForLine maps source lines and boundary lines to the nearest slide', () => {
  const ranges = slideRanges(deck)
  assert.equal(slideIndexForLine(ranges, 0), 0)
  assert.equal(slideIndexForLine(ranges, 5), 0)
  assert.equal(slideIndexForLine(ranges, 6), 0)
  assert.equal(slideIndexForLine(ranges, 7), 1)
  assert.equal(slideIndexForLine(ranges, 10), 1)
  assert.equal(slideIndexForLine(ranges, 11), 1)
  assert.equal(slideIndexForLine(ranges, 12), 2)
  assert.equal(slideIndexForLine(ranges, 999), 2)
})

test('style and script blocks cannot invent slide boundaries', () => {
  const source = [
    '---',
    'marp: true',
    '---',
    '<style>',
    '---',
    '</style>',
    'before',
    '---',
    'after',
  ].join('\n')
  assert.deepEqual(slideRanges(source), [
    { start: 0, end: 6 },
    { start: 8, end: 8 },
  ])
})

test('a divider-like line inside a multi-line HTML note is not a slide boundary', () => {
  const source = [
    '---',
    'marp: true',
    '---',
    '<!-- multi-line presenter note',
    '---',
    'still the note -->',
    '# One real slide',
    '---',
    '<!-- short notes can share a line with other markup? -->',
    '# Two real slides',
  ].join('\n')
  assert.deepEqual(slideRanges(source), [
    { start: 0, end: 6 },
    { start: 8, end: 9 },
  ])
})

test('cursor offsets round-trip through line and column', () => {
  for (const offset of [0, 1, 23, deck.indexOf('Two'), deck.length]) {
    const position = lineColumnAtOffset(deck, offset)
    assert.equal(offsetForLineColumn(deck, position.line, position.column), offset)
  }
})

test('fingerprints detect the slide that changed when text is edited', () => {
  const before = slideFingerprints(deck)
  const after = slideFingerprints(deck.replace('# Two', '# Two revised'))
  assert.equal(firstChangedSlide(before, after), 1)
  assert.notEqual(before[1], after[1])
  assert.equal(before[0], after[0])
  assert.equal(before[2], after[2])
})

test('adding or removing slides is visible to the change detector', () => {
  const before = slideFingerprints(deck)
  const added = slideFingerprints(deck.replace('# Two', '# Inserted\n\n---\n\n# Two'))
  assert.equal(firstChangedSlide(before, added), 1)
  assert.equal(added.length, 4)
})

test('firstContentLineForSlide skips blank lines', () => {
  assert.equal(firstContentLineForSlide(deck, 0), 5)
  assert.equal(firstContentLineForSlide(deck, 1), 7)
  assert.equal(firstContentLineForSlide(deck, 2), 12)
})

test('isMarpMarkdown requires the Marp frontmatter flag', () => {
  assert.equal(isMarpMarkdown('---\nmarp: true\n---\n\n# Hello'), true)
  assert.equal(isMarpMarkdown('\uFEFF---\r\nmarp: true\r\n---\r\n'), true)
  assert.equal(isMarpMarkdown('---\nmarp: false\n---\n'), false)
  assert.equal(isMarpMarkdown('# Just Markdown'), false)
})

test('splitLines handles CRLF without leaving carriage returns behind', () => {
  assert.deepEqual(splitLines('a\r\nb\rc\n'), ['a', 'b', 'c', ''])
})

test('Tab inserts two spaces at a caret without eating surrounding text', () => {
  const value = '# One\nsecond line\nthird line'
  const caret = value.indexOf('second') + 3
  const edit = indentEdit(value, caret, caret, false)
  assert.equal(edit.value, '# One\nsec  ond line\nthird line')
  assert.equal(edit.start, caret + 2)
  assert.equal(edit.end, caret + 2)
})

test('Tab replaces only a single-line selection with spaces', () => {
  const value = '# One\nsecond line'
  const start = value.indexOf('second')
  const end = start + 'second'.length
  const edit = indentEdit(value, start, end, false)
  assert.equal(edit.value, '# One\n   line')
  assert.equal(edit.value.slice(edit.start, edit.end), '')
})

test('Tab indents every line of a multi-line selection and preserves the selection', () => {
  const value = '# One\nsecond\nthird\nfourth'
  const start = value.indexOf('second')
  const end = value.indexOf('third') + 'third'.length
  const edit = indentEdit(value, start, end, false)
  assert.equal(edit.value, '# One\n  second\n  third\nfourth')
  assert.equal(edit.value.slice(edit.start, edit.end), 'second\n  third')
})

test('Shift+Tab outdents each touched line including a trailing-newline selection', () => {
  const value = '# One\n  second\n    third\n  fourth'
  const start = value.indexOf('second')
  const end = value.indexOf('fourth')
  const edit = indentEdit(value, start, end, true)
  assert.equal(edit.value, '# One\nsecond\n  third\nfourth')
  assert.equal(edit.value.slice(edit.start, edit.end), 'second\n  third\n')
})

test('Shift+Tab on unindented lines is a no-op', () => {
  const value = 'one\ntwo'
  const start = value.indexOf('one')
  const edit = indentEdit(value, start, value.length, true)
  assert.equal(edit.changed, false)
  assert.equal(edit.value, value)
})

test('undo and redo token edits never double-indent or delete selected text', () => {
  const original = 'one\ntwo\nthree'
  let value = original
  let selection = { start: value.indexOf('two'), end: value.indexOf('three') }
  for (let round = 0; round < 3; round += 1) {
    const indented = indentEdit(value, selection.start, selection.end, false)
    assert.equal(indented.changed, true)
    assert.equal(indented.value.includes('two'), true)
    assert.equal(indented.value.includes('three'), true)
    assert.equal(indented.value.includes('  two'), true)
    assert.equal(indented.value.includes('\nthree'), true)
    value = indented.value
    selection = { start: indented.start, end: indented.end }
    const outdented = indentEdit(value, selection.start, selection.end, true)
    assert.equal(outdented.changed, true)
    assert.equal(outdented.value, original)
    value = outdented.value
    selection = { start: outdented.start, end: outdented.end }
  }
})

test('Tab never removes a single-line selection before inserting the spaces', () => {
  const source = '# Keep this heading'
  const start = source.indexOf('Keep')
  const result = indentEdit(source, start, start + 4, false)
  assert.notEqual(result.value, source)
  assert.equal(result.value, '#    this heading')
  assert.equal(result.value.includes('Keep'), false)
})
