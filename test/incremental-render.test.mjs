import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Marp } from '@marp-team/marp-core'
import { allowsRawHtml } from '../shared/slides.js'
import { createDeckService } from '../lib/deck-service.js'
import { assemblePreviewDocument, buildPreviewDocument, scopePreviewCss } from '../lib/marp-renderer.js'
import { hasAuthorScript } from '../lib/incremental-engine.js'

const MARP_OPTIONS = {
  math: { lib: 'katex', katexFontPath: '/api/marp-preview/katex-fonts/' },
  emoji: { shortcode: true, unicode: false },
  minifyCSS: true,
}
const baselineEngines = {
  safe: new Marp(MARP_OPTIONS),
  raw: new Marp({ ...MARP_OPTIONS, html: true }),
}

/** Ground truth: a plain Marp instance rendering the whole deck as an array. */
function baseline(content) {
  const mode = allowsRawHtml(content) ? 'raw' : 'safe'
  const rendered = baselineEngines[mode].render(content, { htmlAsArray: true })
  return {
    mode,
    slides: rendered.html,
    css: scopePreviewCss(rendered.css),
  }
}

const DECK = [
  '---',
  'marp: true',
  'theme: default',
  'paginate: true',
  'size: 16:9',
  'math: katex',
  'header: "Incremental probe"',
  '---',
  '',
  '<style>',
  'section { background-color: #F6F1E8; color: #202124; font-size: 29.34px; padding: 64px; }',
  'section.blank { display: flex; flex-direction: column; justify-content: flex-start; }',
  'section .katex { font-size: 1em; }',
  '</style>',
  '',
  '<!-- _class: blank -->',
  '# Alpha',
  '',
  'Intro with $a^2 + b^2 = c^2$.',
  '',
  '---',
  '',
  '<!-- _class: blank -->',
  '# Beta',
  '',
  '- one',
  '- two',
  '',
  '---',
  '',
  '<!-- _class: blank -->',
  '# Gamma',
  '',
  'A manual edit target.',
  '',
  '---',
  '',
  '<!-- _class: blank -->',
  '# Delta',
  '',
  '| A | B |',
  '|---|---|',
  '| 1 | 2 |',
  '',
  '---',
  '',
  '<!-- _class: blank -->',
  '# Epsilon',
  '',
  'Some text.',
  '',
  '---',
  '',
  '<!-- _class: blank -->',
  '# Zeta',
  '',
  'Final slide.',
  '',
].join('\n')

const OTHER_DECK = ['---', 'marp: true', 'theme: default', '---', '', '# Other deck', '', 'Text.', ''].join('\n')

const RAW_DECK = [
  '---',
  'marp: true',
  'theme: default',
  'paginate: true',
  'size: 16:9',
  'math: katex',
  'html: true',
  '---',
  '',
  '<style>',
  'section { background-color: #F6F1E8; color: #202124; font-size: 29.34px; padding: 64px; }',
  '</style>',
  '',
  '# Raw One',
  '',
  '<div class="raw-badge">RAW-OK</div>',
  '',
  '---',
  '',
  '# Raw Two',
  '',
  '<iframe src="assets/activity.html" title="Activity demo"></iframe>',
  '',
  '---',
  '',
  '# Raw Three',
  '',
  'Final raw text.',
  '',
].join('\n')

const SCRIPT_DECK = [
  '---',
  'marp: true',
  'theme: default',
  'html: true',
  '---',
  '',
  '# Script deck',
  '',
  '<script>window.__marpIncrementalProbe = 1</script>',
  '',
  'Default script text.',
  '',
].join('\n')

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-incremental-'))
  const workspace = path.join(root, 'workspace')
  const lesson = path.join(workspace, 'lessons', 'demo')
  await fs.mkdir(path.join(lesson, 'assets'), { recursive: true })
  const files = {
    deck: path.join(lesson, 'deck.md'),
    other: path.join(lesson, 'other.md'),
    raw: path.join(lesson, 'raw.md'),
    script: path.join(lesson, 'script.md'),
  }
  await fs.writeFile(files.deck, DECK, 'utf8')
  await fs.writeFile(files.other, OTHER_DECK, 'utf8')
  await fs.writeFile(files.raw, RAW_DECK, 'utf8')
  await fs.writeFile(files.script, SCRIPT_DECK, 'utf8')
  await fs.writeFile(path.join(lesson, 'assets', 'activity.html'), '<button>Activity</button>', 'utf8')
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const workspaces = [{ id: 'workspace-a', title: 'Incremental workspace', path: workspace }]
  const service = createDeckService({ getWorkspaces: () => workspaces })
  return { root, workspace, lesson, files, service }
}

/**
 * Verify a full reply against plain Marp and return the new visible state.
 * @param {any} reply
 * @param {string} content
 * @param {string} baseHref
 */
function adopt(reply, content, baseHref) {
  const expected = baseline(content)
  assert.equal(reply.slideCount, expected.slides.length)
  assert.equal(typeof reply.renderId, 'string')
  assert.ok(reply.renderId.length > 0)
  assert.ok(reply.html && typeof reply.html === 'string')
  assert.equal(reply.incremental, false)
  assert.equal(reply.html, assemblePreviewDocument({ slides: expected.slides, scopedCss: expected.css, baseHref }).html)
  return {
    renderId: reply.renderId,
    slides: expected.slides,
    css: expected.css,
    content,
    baseHref,
  }
}

/**
 * Verify an incremental patch against the previous visible state and against
 * plain Marp's full render of the new content, then return the new state.
 * @param {any} reply
 * @param {{renderId:string, slides:string[], css:string, content:string, baseHref:string}} previous
 * @param {string} content
 */
function adoptPatch(reply, previous, content) {
  const expected = baseline(content)
  assert.equal(reply.incremental, true)
  assert.equal(reply.baseRenderId, previous.renderId)
  assert.notEqual(reply.renderId, previous.renderId)
  assert.equal(reply.slideCount, expected.slides.length)
  assert.equal(Object.hasOwn(reply, 'html'), false)
  assert.ok(Array.isArray(reply.changedSlides))
  assert.equal(reply.cssChanged, typeof reply.css === 'string')
  const seen = new Set()
  const patchedSlides = previous.slides.slice()
  for (const change of reply.changedSlides) {
    assert.ok(Number.isInteger(change.index))
    assert.ok(change.index >= 0 && change.index < patchedSlides.length)
    assert.equal(seen.has(change.index), false)
    seen.add(change.index)
    assert.equal(typeof change.svg, 'string')
    assert.match(change.svg, /^<svg\b[^>]*data-marpit-svg/)
    patchedSlides[change.index] = change.svg
  }
  const patchedCss = reply.cssChanged ? reply.css : previous.css
  assert.deepEqual(patchedSlides, expected.slides)
  assert.equal(patchedCss, expected.css)
  assert.equal(patchedSlides.length, previous.slides.length, 'a patch must not change the shell list')
  return { ...previous, renderId: reply.renderId, slides: expected.slides, css: expected.css, content }
}

async function stateFor(service, file, content = null) {
  const source = content ?? await fs.readFile(file, 'utf8')
  const { baseHref } = await service.readDeck(file)
  const reply = await service.renderDeck({ path: file, ...(content === null ? {} : { content: source }) })
  return adopt(reply, source, baseHref)
}

async function patchWith(service, file, previous, content) {
  const reply = await service.renderDeck({ path: file, content, baseRenderId: previous.renderId })
  return adoptPatch(reply, previous, content)
}

test('full documents keep the existing contract and mark deck CSS for patch messages', async (t) => {
  const { service, files } = await fixture(t)
  const { html, slideCount } = buildPreviewDocument({ content: DECK, baseHref: '/assets/' })
  assert.equal(slideCount, 6)
  assert.match(html, /^<!doctype html>/i)
  assert.match(html, /<style data-marp-deck-css>/)
  assert.match(html, /type === 'patch'|type === "patch"/)
  assert.match(html, /type: 'patched'/)
  assert.match(html, /data-marp-preview-ready/)

  const state = await stateFor(service, files.deck)
  assert.equal(state.slides.length, 6)
  const reply = await service.renderDeck({ path: files.deck, content: state.content })
  assert.equal(reply.incremental, false)
  assert.equal(reply.baseRenderId, undefined)
  assert.equal(reply.html, assemblePreviewDocument({ slides: state.slides, scopedCss: state.css, baseHref: state.baseHref }).html)
  assert.notEqual(reply.renderId, state.renderId)
})

test('text, CSS, global-directive and slug edits re-render only changed slides', async (t) => {
  const { service, files } = await fixture(t)
  const file = files.deck
  let state = await stateFor(service, file)

  // Inserting a line in slide 3 shifts source line numbers of every later
  // slide, but only slide 3's rendered SVG changes. The rest must be reused.
  const textEdited = state.content.replace('A manual edit target.', 'A manual edit target.\n\nFresh text with $x^2$ and **bold**.')
  const textReply = await service.renderDeck({ path: file, content: textEdited, baseRenderId: state.renderId })
  assert.deepEqual(textReply.changedSlides.map((change) => change.index), [2])
  assert.equal(textReply.cssChanged, false)
  state = adoptPatch(textReply, state, textEdited)

  // A CSS-only edit changes the stylesheet, not slide shell HTML. Slide 0's
  // style token changes digest, but its rendered SVG is byte-identical and must
  // not be sent or be considered visually changed by itself.
  const styleEdited = state.content.replace('#F6F1E8', '#F0EADF')
  const styleReply = await service.renderDeck({ path: file, content: styleEdited, baseRenderId: state.renderId })
  assert.deepEqual(styleReply.changedSlides, [])
  assert.equal(styleReply.cssChanged, true)
  assert.match(styleReply.css, /#F0EADF/i)
  assert.match(styleReply.css, /div\.marpit \.marp-slide-shell > svg > foreignObject > section/)
  state = adoptPatch(styleReply, state, styleEdited)

  // A global directive leaks onto all following slides, so all of them are
  // re-rendered as a batch while CSS stays cached.
  const directiveEdited = state.content.replace(
    '<!-- _class: blank -->\n# Gamma',
    '<!-- _class: blank -->\n<!-- backgroundColor: #ffeecc -->\n# Gamma',
  )
  const directiveReply = await service.renderDeck({ path: file, content: directiveEdited, baseRenderId: state.renderId })
  assert.deepEqual(directiveReply.changedSlides.map((change) => change.index), [2, 3, 4, 5])
  assert.equal(directiveReply.cssChanged, false)
  state = adoptPatch(directiveReply, state, directiveEdited)

  // Making slide 2's heading collide with slide 3 changes both the new slug and
  // the existing later duplicate's suffix. Both SVGs must be regenerated.
  const slugEdited = state.content.replace('# Beta', '# Gamma')
  const slugReply = await service.renderDeck({ path: file, content: slugEdited, baseRenderId: state.renderId })
  assert.deepEqual(slugReply.changedSlides.map((change) => change.index), [1, 2])
  assert.equal(slugReply.cssChanged, false)
  state = adoptPatch(slugReply, state, slugEdited)
  assert.match(state.slides[1], /id="gamma"/)
  assert.match(state.slides[2], /id="gamma-1"/)
})

test('theme and size changes invalidate packed CSS and re-render affected slides', async (t) => {
  const { service, files } = await fixture(t)
  const file = files.deck
  let state = await stateFor(service, file)

  const resized = state.content.replace('size: 16:9', 'size: 4:3')
  const resizeReply = await service.renderDeck({ path: file, content: resized, baseRenderId: state.renderId })
  assert.equal(resizeReply.cssChanged, true)
  assert.equal(resizeReply.changedSlides.length, state.slides.length)
  assert.ok(resizeReply.changedSlides.every((change) => /data-size="4:3"/.test(change.svg)))
  state = adoptPatch(resizeReply, state, resized)

  const themed = state.content.replace('theme: default', 'theme: gaia')
  const themeReply = await service.renderDeck({ path: file, content: themed, baseRenderId: state.renderId })
  assert.equal(themeReply.cssChanged, true)
  assert.equal(themeReply.changedSlides.length, state.slides.length)
  assert.match(themeReply.css, /gaia|#0288d1/i)
  state = adoptPatch(themeReply, state, themed)

  // Reverting to the original theme/size must still match a full baseline (the
  // CSS cache may serve it, but only when every pack input matches).
  const reverted = themed.replace('theme: gaia', 'theme: default').replace('size: 4:3', 'size: 16:9')
  const revertReply = await service.renderDeck({ path: file, content: reverted, baseRenderId: state.renderId })
  assert.equal(revertReply.cssChanged, true)
  state = adoptPatch(revertReply, state, reverted)
})

test('slide insertion/deletion and stale, cross-deck or mode-mismatched bases use full documents', async (t) => {
  const { service, files } = await fixture(t)
  const file = files.deck
  let state = await stateFor(service, file)

  // Adding a slide changes pagination totals, slide ids and total slide count.
  const appended = `${state.content.trimEnd()}\n\n---\n\n# Appended\n\nA new last slide.\n`
  const appendReply = await service.renderDeck({ path: file, content: appended, baseRenderId: state.renderId })
  assert.equal(appendReply.incremental, false)
  assert.equal(appendReply.slideCount, 7)
  state = adopt(appendReply, appended, state.baseHref)

  // Removing it again is structural too; never send an index-based patch.
  const deleteReply = await service.renderDeck({ path: file, content: state.content.replace(/\n\n---\n\n# Appended[\s\S]*$/, ''), baseRenderId: state.renderId })
  assert.equal(deleteReply.incremental, false)
  assert.equal(deleteReply.slideCount, 6)
  state = adopt(deleteReply, state.content.replace(/\n\n---\n\n# Appended[\s\S]*$/, ''), state.baseHref)

  // Unknown/stale id.
  const unknown = await service.renderDeck({ path: file, content: state.content, baseRenderId: 'pr_does_not_exist' })
  assert.equal(unknown.incremental, false)
  assert.ok(unknown.html)

  // A valid base from a different deck path is never used as this deck's base.
  const other = await stateFor(service, files.other)
  const cross = await service.renderDeck({ path: files.other, content: OTHER_DECK.replace('Text.', 'Edited text.'), baseRenderId: state.renderId })
  assert.equal(cross.incremental, false)
  assert.ok(cross.html)
  assert.equal(other.slides.length, 1)

  // Toggling the deck-level HTML policy switches the engine; a safe-mode
  // snapshot can never seed a raw-HTML render (or vice versa).
  const rawToggle = state.content
    .replace('math: katex', 'math: katex\nhtml: true')
    .replace('A manual edit target.', 'A manual edit target.\n\n<div class="raw-note">RAW DIV</div>')
  const toggleReply = await service.renderDeck({ path: file, content: rawToggle, baseRenderId: state.renderId })
  assert.equal(toggleReply.incremental, false)
  assert.match(toggleReply.html, /class="raw-note">RAW DIV/)
  assert.equal(hasAuthorScript(rawToggle), false)
  const rawState = adopt(toggleReply, rawToggle, state.baseHref)

  // The new raw-mode full snapshot can patch normally once the HTML policy is
  // stable; the raw div must survive untouched in unchanged slides.
  const rawEdited = rawToggle.replace('Some text.', 'Some raw-mode text.')
  const rawReply = await service.renderDeck({ path: file, content: rawEdited, baseRenderId: rawState.renderId })
  assert.deepEqual(rawReply.changedSlides.map((change) => change.index), [4])
  assert.equal(rawReply.cssChanged, false)
  adoptPatch(rawReply, rawState, rawEdited)
})

test('raw HTML iframe decks patch local edits but author scripts fall back to full reloads', async (t) => {
  const { service, files } = await fixture(t)
  const rawState = await stateFor(service, files.raw)

  const textEdited = rawState.content.replace('Final raw text.', 'Final raw text.\n\nNew prose with $y^2$.')
  const textReply = await service.renderDeck({ path: files.raw, content: textEdited, baseRenderId: rawState.renderId })
  assert.deepEqual(textReply.changedSlides.map((change) => change.index), [2])
  // Introducing the first maths expression in this raw deck also adds the
  // KaTeX stylesheet to the packed CSS; that must be sent with the patch.
  assert.equal(textReply.cssChanged, true)
  assert.match(textReply.css, /\.katex/)
  // The iframe slide was not replaced, so the live iframe is preserved.
  assert.equal(textReply.changedSlides.some((change) => change.index === 1), false)
  const stateAfterText = adoptPatch(textReply, rawState, textEdited)

  const rawEdited = textEdited.replace('RAW-OK</div>', 'RAW-OK-EDITED</div>')
  const rawReply = await service.renderDeck({ path: files.raw, content: rawEdited, baseRenderId: stateAfterText.renderId })
  assert.deepEqual(rawReply.changedSlides.map((change) => change.index), [0])
  assert.match(rawReply.changedSlides[0].svg, /RAW-OK-EDITED/)
  assert.equal(rawReply.cssChanged, false)
  adoptPatch(rawReply, stateAfterText, rawEdited)

  // An author <script> inserted via innerHTML would not execute. Both the first
  // and every subsequent render of that raw script deck stay on the full path.
  assert.equal(hasAuthorScript(SCRIPT_DECK), true)
  let scriptState = await stateFor(service, files.script)
  const scriptEdited = scriptState.content.replace('Default script text.', 'Edited script text.')
  const firstScriptReply = await service.renderDeck({ path: files.script, content: scriptEdited, baseRenderId: scriptState.renderId })
  assert.equal(firstScriptReply.incremental, false)
  assert.equal(Object.hasOwn(firstScriptReply, 'changedSlides'), false)
  assert.match(firstScriptReply.html, /__marpIncrementalProbe/)
  scriptState = adopt(firstScriptReply, scriptEdited, scriptState.baseHref)
  const secondEdited = scriptEdited.replace('Edited script text.', 'Edited again.')
  const secondScriptReply = await service.renderDeck({ path: files.script, content: secondEdited, baseRenderId: scriptState.renderId })
  assert.equal(secondScriptReply.incremental, false)
  assert.match(secondScriptReply.html, /Edited again\./)
})

test('render-id snapshots are an LRU capped at six entries', async (t) => {
  const { service, files } = await fixture(t)
  const file = files.other
  const initial = await stateFor(service, file)
  const ids = []
  for (let index = 0; index < 6; index += 1) {
    const reply = await service.renderDeck({ path: file, content: initial.content })
    assert.equal(reply.incremental, false)
    ids.push(reply.renderId)
    assert.equal(new Set([initial.renderId, ...ids]).size, ids.length + 1, 'every renderId is unique')
  }
  // Seven snapshots were remembered over time; the oldest (initial) is gone.
  const evicted = await service.renderDeck({ path: file, content: initial.content.replace('Text.', 'Evicted?'), baseRenderId: initial.renderId })
  assert.equal(evicted.incremental, false)
  // A still-live base (the most recent id) patches normally.
  const live = await service.renderDeck({ path: file, content: initial.content.replace('Text.', 'Live edit.'), baseRenderId: ids.at(-1) })
  assert.equal(live.incremental, true)
  assert.equal(live.baseRenderId, ids.at(-1))
})

test('preview script implements patch validation, CSS replacement, active-state preservation and ack', () => {
  const { html } = buildPreviewDocument({ content: DECK, baseHref: '/assets/' })
  assert.match(html, /data-marp-deck-css/)
  assert.match(html, /style\[data-marp-deck-css\]/)
  assert.match(html, /changedSlides/)
  assert.match(html, /data-marpit-svg/)
  assert.match(html, /replaceChild\(replacements\[j\]\.next, previous\)/)
  assert.match(html, /type: 'patched'/)
  assert.match(html, /patchId: data\.patchId/)
  // Only the SVG inside an existing shell is replaced; applyPreviewPatch never
  // assigns shell classes or slide indices.
  assert.match(html, /var next = template\.content\.firstElementChild;/)
  assert.match(html, /shell\.replaceChild\(replacements\[j\]\.next, previous\)/)
  assert.match(html, /fitActive\(\);\s*\n\s*queueFit\(\);/)
})
