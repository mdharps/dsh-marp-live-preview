import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import {
  clampSlideIndex,
  normalizeSlideInput,
  parseSlideJump,
  slideNumberText,
} from '../shared/slide-jump.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const componentPath = path.join(root, 'src', 'slide-number-input.jsx')

test('parseSlideJump accepts in-range 1-based slide numbers', () => {
  assert.deepEqual(parseSlideJump('1', 59), { valid: true, index: 0, value: '1', reason: 'ok' })
  assert.deepEqual(parseSlideJump('55', 59), { valid: true, index: 54, value: '55', reason: 'ok' })
  assert.deepEqual(parseSlideJump('59', 59), { valid: true, index: 58, value: '59', reason: 'ok' })
  assert.deepEqual(parseSlideJump(3, 10), { valid: true, index: 2, value: '3', reason: 'ok' })
})

test('parseSlideJump trims surrounding whitespace and normalises leading zeros', () => {
  assert.deepEqual(parseSlideJump('  12  ', 59), { valid: true, index: 11, value: '12', reason: 'ok' })
  assert.deepEqual(parseSlideJump('\t05\n', 59), { valid: true, index: 4, value: '5', reason: 'ok' })
  assert.deepEqual(parseSlideJump('0059', 59), { valid: true, index: 58, value: '59', reason: 'ok' })
  assert.deepEqual(parseSlideJump('\u00a012\u00a0', 59), { valid: true, index: 11, value: '12', reason: 'ok' })

  // Only the edges may be whitespace: a space inside a number is not a number.
  assert.equal(parseSlideJump('1 2', 59).valid, false)
  assert.equal(parseSlideJump('5\t5', 59).valid, false)
  assert.equal(parseSlideJump('5\n', 59).valid, true)
})

test('parseSlideJump rejects decimals and every other non-integer spelling', () => {
  for (const raw of ['2.5', '2.0', '1.0', '.5', '2.', '1,5', '1e2', '2E0', '+2', '1/2', '0x10', 'NaN', 'Infinity', '5px', '１２']) {
    const result = parseSlideJump(raw, 59)
    assert.equal(result.valid, false, `expected ${JSON.stringify(raw)} to be rejected`)
    assert.equal(result.index, null)
    assert.equal(result.value, null)
    assert.equal(result.reason, 'invalid')
  }
  assert.equal(parseSlideJump(2.5, 59).valid, false)
  assert.equal(parseSlideJump(-1, 59).valid, false)
})

test('parseSlideJump rejects zero, negatives, and overflow instead of clamping', () => {
  for (const raw of ['0', '00', '000']) {
    assert.deepEqual(parseSlideJump(raw, 59), { valid: false, index: null, value: null, reason: 'out-of-range' })
  }
  for (const raw of ['-1', '-59', '-0']) {
    const result = parseSlideJump(raw, 59)
    assert.equal(result.valid, false)
    assert.equal(result.reason, 'invalid')
  }
  for (const raw of ['60', '100', '999', '9007199254740992', '9'.repeat(400)]) {
    assert.deepEqual(parseSlideJump(raw, 59), { valid: false, index: null, value: null, reason: 'out-of-range' })
  }
  assert.equal(parseSlideJump('59', 58).reason, 'out-of-range')
  assert.equal(parseSlideJump('2', 1).reason, 'out-of-range')
})

test('parseSlideJump rejects empty, missing, and non-text input', () => {
  for (const raw of ['', '   ', '\t\n', null, undefined, true, false, {}, [], Infinity, NaN]) {
    const result = parseSlideJump(raw, 59)
    assert.equal(result.valid, false, `expected ${String(raw)} to be rejected`)
    assert.equal(result.reason, 'empty')
  }
  for (const raw of ['abc', 'slide 5', '5?', 'five']) {
    const result = parseSlideJump(raw, 59)
    assert.equal(result.valid, false)
    assert.equal(result.reason, 'invalid')
  }
})

test('parseSlideJump refuses to parse against a deck with no slides', () => {
  for (const total of [0, -1, -59, NaN, 'nope', null, undefined]) {
    assert.deepEqual(parseSlideJump('1', total), { valid: false, index: null, value: null, reason: 'no-slides' })
  }
  // Non-numeric raw input keeps its more specific reason even with no deck.
  assert.equal(parseSlideJump('', 0).reason, 'empty')
  assert.equal(parseSlideJump('abc', 0).reason, 'invalid')
  // Numeric totals are tolerated the same way the component tolerates them.
  assert.deepEqual(parseSlideJump('10', '10'), { valid: true, index: 9, value: '10', reason: 'ok' })
})

test('normalizeSlideInput resolves valid input to a 0-based index and canonical value', () => {
  assert.deepEqual(normalizeSlideInput('55', 54, 59), {
    valid: true, index: 54, value: '55', changed: false, reason: 'ok',
  })
  assert.deepEqual(normalizeSlideInput(' 05 ', 4, 10), {
    valid: true, index: 4, value: '5', changed: false, reason: 'ok',
  })
  assert.deepEqual(normalizeSlideInput('1', 9, 10), {
    valid: true, index: 0, value: '1', changed: true, reason: 'ok',
  })
  assert.deepEqual(normalizeSlideInput('10', 0, 10), {
    valid: true, index: 9, value: '10', changed: true, reason: 'ok',
  })
})

test('normalizeSlideInput treats a valid same-slide entry as a no-op', () => {
  assert.equal(normalizeSlideInput('55', 54, 59).changed, false)
  assert.equal(normalizeSlideInput('055', 54, 59).changed, false)
  assert.equal(normalizeSlideInput('1', 0, 59).changed, false)
  assert.equal(normalizeSlideInput('59', 58, 59).changed, false)
})

test('normalizeSlideInput reverts invalid or out-of-range text to the current slide', () => {
  const cases = [
    ['', 'empty'],
    ['   ', 'empty'],
    ['abc', 'invalid'],
    ['2.5', 'invalid'],
    ['-3', 'invalid'],
    ['0', 'out-of-range'],
    ['60', 'out-of-range'],
    ['999', 'out-of-range'],
    ['9'.repeat(400), 'out-of-range'],
  ]
  for (const [raw, reason] of cases) {
    assert.deepEqual(normalizeSlideInput(raw, 54, 59), {
      valid: false, index: 54, value: '55', changed: false, reason,
    }, `unexpected fallback for ${JSON.stringify(raw)}`)
  }
  assert.deepEqual(normalizeSlideInput('5', 3, 0), {
    valid: false, index: 0, value: '0', changed: false, reason: 'no-slides',
  })
})

test('normalizeSlideInput clamps the fallback when current is stale or out of range', () => {
  assert.deepEqual(normalizeSlideInput('', -5, 10), {
    valid: false, index: 0, value: '1', changed: false, reason: 'empty',
  })
  assert.deepEqual(normalizeSlideInput('', 42, 10), {
    valid: false, index: 9, value: '10', changed: false, reason: 'empty',
  })
  assert.deepEqual(normalizeSlideInput('', NaN, 10), {
    valid: false, index: 0, value: '1', changed: false, reason: 'empty',
  })
  // A target equal to the clamped current slide needs no jump call.
  assert.deepEqual(normalizeSlideInput('10', 42, 10), {
    valid: true, index: 9, value: '10', changed: false, reason: 'ok',
  })
})

test('clampSlideIndex and slideNumberText keep the toolbar within the deck', () => {
  assert.equal(clampSlideIndex(0, 59), 0)
  assert.equal(clampSlideIndex(54, 59), 54)
  assert.equal(clampSlideIndex(59, 59), 58)
  assert.equal(clampSlideIndex(-3, 59), 0)
  assert.equal(clampSlideIndex(999, 59), 58)
  assert.equal(clampSlideIndex(NaN, 59), 0)
  assert.equal(clampSlideIndex(3.9, 10), 3)
  assert.equal(clampSlideIndex(5, 0), 0)
  assert.equal(clampSlideIndex(5, -1), 0)

  assert.equal(slideNumberText(0, 59), '1')
  assert.equal(slideNumberText(54, 59), '55')
  assert.equal(slideNumberText(58, 59), '59')
  assert.equal(slideNumberText(999, 59), '59')
  assert.equal(slideNumberText(-3, 59), '1')
  assert.equal(slideNumberText(0, 0), '0')
  assert.equal(slideNumberText(5, -2), '0')
  assert.equal(slideNumberText('4', '10'), '5')
})

async function loadComponentRenderer() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'marp-slide-jump-test-'))
  const outfile = path.join(tempDir, 'component.cjs')
  const source = [
    "import { createElement } from 'react'",
    "import { renderToStaticMarkup } from 'react-dom/server'",
    `import { SlideNumberInput } from ${JSON.stringify(componentPath)}`,
    'export function render(props) { return renderToStaticMarkup(createElement(SlideNumberInput, props)) }',
  ].join('\n')
  try {
    const result = await build({
      stdin: { contents: source, resolveDir: root, sourcefile: 'slide-jump-component-test.js', loader: 'js' },
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      target: 'node20',
      jsx: 'transform',
      jsxFactory: 'h',
      jsxFragment: 'Fragment',
      logLevel: 'silent',
    })
    await fs.writeFile(outfile, result.outputFiles[0].text, 'utf8')
    const module = createRequire(import.meta.url)(outfile)
    return module.render
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true })
  }
}

let rendererPromise
function getComponentRenderer() {
  rendererPromise ??= loadComponentRenderer()
  return rendererPromise
}

test('SlideNumberInput renders a labelled numeric input followed by the total', async () => {
  const render = await getComponentRenderer()
  const html = render({
    current: 54,
    total: 59,
    onJump() {},
    ariaLabel: 'Jump to slide number',
    title: 'Type a number and press Enter',
  })

  assert.match(html, /^<span class="mp-slide-jump mp-slide-count"><span class="mp-slide-jump-label" aria-hidden="true">Slide<\/span>/)
  assert.match(html, /<input[^>]*class="mp-slide-jump-input"/i)
  assert.match(html, /<input[^>]*type="text"/i)
  assert.match(html, /<input[^>]*inputmode="numeric"/i)
  assert.match(html, /<input[^>]*pattern="\[0-9\]\*"/i)
  assert.match(html, /<input[^>]*value="55"/i)
  assert.match(html, /<input[^>]*aria-label="Jump to slide number"/i)
  assert.match(html, /<input[^>]*title="Type a number and press Enter"/i)
  assert.match(html, /<span class="mp-slide-jump-total">of 59<\/span>/)
  assert.match(html, /<span class="mp-sr-only mp-slide-jump-status" role="status" aria-live="polite" aria-atomic="true">Slide 55 of 59<\/span><\/span>$/)
  assert.doesNotMatch(html, /disabled/)
})

test('SlideNumberInput clamps a stale current slide and disables itself for an empty deck', async () => {
  const render = await getComponentRenderer()

  const stale = render({ current: 999, total: 59, onJump() {} })
  assert.match(stale, /<input[^>]*value="59"/)
  assert.match(stale, /aria-label="Slide number"/)
  assert.match(stale, /title="Type a slide number from 1 to 59 and press Enter to jump"/)
  assert.match(stale, /of 59/)

  const empty = render({ current: 0, total: 0, onJump() {}, ariaLabel: 'Jump to slide' })
  assert.match(empty, /<input[^>]*value="0"/)
  assert.match(empty, /<input[^>]*disabled=""/)
  assert.match(empty, /aria-label="Jump to slide"/)
  assert.match(empty, /title="No slides to jump to"/)
  assert.match(empty, /of 0/)
})
