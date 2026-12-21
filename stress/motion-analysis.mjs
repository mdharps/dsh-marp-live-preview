// Real-Chromium motion analysis for the preview carousel. Read-only against the
// fixtures: it builds the production preview document from lib/marp-renderer.js
// and drives the production PREVIEW_SCRIPT/PREVIEW_CSS in a Chromium iframe.
//
// The harness dispatches a deterministic decelerating wheel stream (the shape
// of trackpad momentum) inside the iframe, then samples every animation frame.
// Headless Chromium needs an explicit frame pump (CDP captureScreenshot) for
// requestAnimationFrame to run continuously; without it rAF is starved.
//
// Usage: node stress/motion-analysis.mjs
// Writes stress/artifacts/motion-analysis.json and exits non-zero on failure.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { buildPreviewDocument } from '../lib/marp-renderer.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const fixtures = {
  '8': { file: path.join(root, 'stress/workspace/lessons/probe-strand/probe-series/01-first-steps/01-first-steps.md'), rel: '01-first-steps' },
  '40': { file: path.join(root, 'stress/workspace/lessons/probe-strand/probe-series/04-long-deck/04-long-deck.md'), rel: '04-long-deck' },
}
const scenarios = [
  { name: 'single-560-from-1', fixture: '8', startIndex: 1, deltas: [560], gap: 16, expect: { active: 2, maxTargetCenter: 45 } },
  { name: 'momentum-pan-from-2', fixture: '8', startIndex: 2, deltas: [200, 170, 140, 115, 95, 78, 62, 48, 36, 26, 17, 10, 6, 3], gap: 16, expect: { active: 4, maxTargetCenter: 65 } },
  { name: 'fast-3x560-from-2', fixture: '8', startIndex: 2, deltas: [560, 560, 560], gap: 30, expect: { active: 6, maxTargetCenter: 160 } },
  { name: 'small-120-from-2', fixture: '8', startIndex: 2, directScroll: 120, expect: { active: 2, maxScrollStep: 45 } },
  { name: 'momentum-pan-40-from-5', fixture: '40', startIndex: 5, deltas: [180, 155, 130, 108, 88, 70, 55, 42, 31, 22, 14, 8, 4], gap: 16, expect: { active: 7, maxTargetCenter: 110 } },
]

const docs = {}
let origin = ''
const parentHtml = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#222}#frame{display:block;width:1100px;height:430px;border:0;margin:10px}</style></head><body><iframe id="frame"></iframe><script>
window.__nav = [];
window.addEventListener('message', function (event) {
  var data = event.data;
  if (!data || data.source !== 'dsh-marp-live-preview-frame') return;
  window.__nav.push({ at: performance.now(), type: data.type, index: data.index });
  if (data.type === 'needs-sync') event.source.postMessage({ source: 'dsh-marp-live-preview', type: 'scroll', index: 0, smooth: false }, '*');
});
</script></body></html>`
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/parent') { response.writeHead(200, { 'Content-Type': 'text/html' }); response.end(parentHtml); return }
    const docMatch = /^\/doc\/(8|40)$/.exec(url.pathname)
    if (docMatch) {
      if (!docs[docMatch[1]]) {
        const fixture = fixtures[docMatch[1]]
        const content = await fs.readFile(fixture.file, 'utf8')
        docs[docMatch[1]] = (await buildPreviewDocument({ content, baseHref: `${origin}/fixture/${fixture.rel}/` })).html
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(docs[docMatch[1]]); return
    }
    const asset = /^\/fixture\/(.+)$/.exec(url.pathname)
    if (asset) {
      const base = path.join(root, 'stress/workspace/lessons/probe-strand/probe-series')
      const target = path.resolve(base, decodeURIComponent(asset[1]))
      if (target.startsWith(path.resolve(base)) && fsSync.existsSync(target)) { response.writeHead(200); fsSync.createReadStream(target).pipe(response); return }
    }
    response.writeHead(404); response.end('not found')
  } catch (error) { response.writeHead(500); response.end(String(error)) }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
origin = `http://127.0.0.1:${server.address().port}`
const bundledChromium = process.env.LOCALAPPDATA + '/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
const executablePath = process.env.MARP_TEST_CHROME ?? await fs.access(bundledChromium).then(() => bundledChromium).catch(() => undefined)
const browser = await chromium.launch({ executablePath, headless: true, timeout: 30_000 })

async function runOnce(scenario) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const cdp = await context.newCDPSession(page)
  let pumping = false
  const pump = setInterval(async () => {
    if (pumping) return
    pumping = true
    try { await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 5 }) } catch {}
    pumping = false
  }, 25)
  try {
    await page.goto(`${origin}/parent`)
    await page.evaluate((fixture) => { document.getElementById('frame').src = '/doc/' + fixture }, scenario.fixture)
    let frame
    for (let i = 0; i < 100; i += 1) { frame = page.frames().find((candidate) => candidate.url().endsWith('/doc/' + scenario.fixture)); if (frame) break; await page.waitForTimeout(50) }
    assert.ok(frame, 'preview iframe did not load')
    await frame.waitForFunction(() => document.querySelector('.marp-slide-shell.is-active') && document.documentElement.getAttribute('data-marp-preview-ready') === 'true')
    await page.waitForTimeout(500)
    await page.evaluate(({ index }) => { document.getElementById('frame').contentWindow.postMessage({ source: 'dsh-marp-live-preview', type: 'scroll', index, smooth: false }, '*') }, { index: scenario.startIndex })
    await frame.waitForTimeout(350)
    await frame.evaluate(() => {
      const rootNode = document.querySelector('.marpit')
      const t = window.__mpTrace = { frames: [], changes: [], wheels: [], stopped: true }
      let lastSl = null
      new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === 'attributes' && record.attributeName === 'class') {
            const shell = record.target
            t.changes.push({ at: performance.now(), index: Number(shell.getAttribute('data-slide-index')), active: shell.classList.contains('is-active'), width: shell.getBoundingClientRect().width, sl: rootNode.scrollLeft })
          }
        }
      }).observe(rootNode, { subtree: true, attributes: true, attributeFilter: ['class'] })
      function sample() {
        if (t.stopped) return
        const rootRect = rootNode.getBoundingClientRect()
        const shells = [...document.querySelectorAll('.marp-slide-shell')]
        const active = shells.findIndex((shell) => shell.classList.contains('is-active'))
        const activeRect = active >= 0 ? shells[active].getBoundingClientRect() : null
        const record = { at: performance.now(), sl: Math.round(rootNode.scrollLeft * 100) / 100, active, activeW: activeRect ? Math.round(activeRect.width * 10) / 10 : 0, centerDelta: activeRect ? Math.round(((activeRect.left + activeRect.width / 2) - (rootRect.left + rootRect.width / 2)) * 100) / 100 : null }
        if (lastSl !== record.sl || t.frames.length === 0) record.changed = true
        lastSl = record.sl
        t.frames.push(record)
        requestAnimationFrame(sample)
      }
      window.__startTrace = () => { t.stopped = false; t.frames = []; t.changes = []; t.wheels = []; lastSl = null; requestAnimationFrame(sample) }
      window.__stopTrace = () => { t.stopped = true }
    })
    await frame.evaluate(() => window.__startTrace())
    for (let wait = 0; wait < 40; wait += 1) { if (await frame.evaluate(() => window.__mpTrace.frames.length) >= 3) break; await page.waitForTimeout(25) }
    if ((scenario.directScroll ?? null) !== null) {
      await frame.evaluate(({ amount }) => { const rootNode = document.querySelector('.marpit'); window.__mpTrace.lastWheelAt = performance.now(); rootNode.scrollLeft += amount; rootNode.dispatchEvent(new Event('scroll')) }, { amount: scenario.directScroll })
    } else {
      await frame.evaluate(async ({ deltas, gap }) => {
        const rootNode = document.querySelector('.marpit')
        const t = window.__mpTrace
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        for (const delta of deltas) {
          const at = performance.now()
          rootNode.dispatchEvent(new WheelEvent('wheel', { deltaY: delta, deltaX: 0, deltaMode: 0, bubbles: true, cancelable: true }))
          t.wheels.push({ at, delta, slAfter: rootNode.scrollLeft })
          await sleep(gap)
        }
        t.lastWheelAt = performance.now()
      }, { deltas: scenario.deltas, gap: scenario.gap })
    }
    await frame.waitForTimeout(1700)
    const data = await frame.evaluate(() => { window.__stopTrace(); return window.__mpTrace })
    const nav = await page.evaluate(() => window.__nav.slice(-6))
    return { data, nav, errors }
  } finally {
    clearInterval(pump)
    await context.close()
  }
}

function summarize(scenario, data, nav) {
  const frames = data.frames
  const anchor = data.lastWheelAt ?? data.wheels[data.wheels.length - 1]?.at ?? 0
  const timed = frames.map((frame) => ({ ...frame, t: frame.at - anchor }))
  const promotion = data.changes.find((change) => change.active)
  const promoAt = promotion ? promotion.at - anchor : null
  const final = timed[timed.length - 1]
  const post = timed.filter((frame) => frame.t >= (promoAt ?? 0) - 2)
  const finalActive = final.active
  const activeFrames = post.filter((frame) => frame.active === finalActive)
  const centerDeltas = activeFrames.map((frame) => frame.centerDelta).filter((value) => value !== null)
  const targetCenterAtFirstActiveFrame = activeFrames[0]?.centerDelta ?? null
  const maxTargetCenter = centerDeltas.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  let maxWidthStep = 0
  for (let i = 1; i < activeFrames.length; i += 1) maxWidthStep = Math.max(maxWidthStep, Math.abs(activeFrames[i].activeW - activeFrames[i - 1].activeW))
  let maxScrollStep = 0
  for (let i = 1; i < post.length; i += 1) maxScrollStep = Math.max(maxScrollStep, Math.abs(post[i].sl - post[i - 1].sl))
  const intervals = []
  for (let i = 1; i < post.length; i += 1) intervals.push(post[i].at - post[i - 1].at)
  intervals.sort((a, b) => a - b)
  const quantile = (values, p) => values.length ? values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))] : 0
  const widths = activeFrames.map((frame) => frame.activeW)
  const intermediateWidths = new Set(widths.filter((width) => width > 405 && width < 700).map((width) => Math.round(width / 10))).size
  let settledAt = null
  for (let i = 0; i < post.length; i += 1) {
    if (post.slice(i).every((frame) => Math.abs(frame.sl - final.sl) < 0.5) && Math.abs(post[i].centerDelta ?? 99) <= 1) { settledAt = post[i].t; break }
  }
  const activeChanges = data.changes.filter((change) => change.at >= anchor - 4).map((change) => ({ at: Math.round(change.at - anchor), index: change.index, active: change.active, width: Math.round(change.width) }))
  return {
    name: scenario.name, fixture: scenario.fixture,
    frames: frames.length, settledAfterLastWheelMs: settledAt === null ? null : Math.round(settledAt),
    final: { active: final.active, scrollLeft: Math.round(final.sl), activeWidth: Math.round(final.activeW), centerDelta: final.centerDelta },
    promotionAtMs: promoAt === null ? null : Math.round(promoAt),
    activeChanges,
    targetCenterAtFirstActiveFramePx: targetCenterAtFirstActiveFrame,
    maxAbsTargetCenterAfterPromotionPx: Math.round(maxTargetCenter * 10) / 10,
    distinctIntermediateWidths: intermediateWidths,
    maxWidthStepPerFramePx: Math.round(maxWidthStep * 10) / 10,
    maxScrollStepPerFramePx: Math.round(maxScrollStep * 10) / 10,
    rAFIntervalMs: { p50: Math.round(quantile(intervals, 0.5) * 10) / 10, p95: Math.round(quantile(intervals, 0.95) * 10) / 10, max: Math.round((intervals[intervals.length - 1] ?? 0) * 10) / 10 },
    navigate: nav.filter((entry) => entry.type === 'navigate').map((entry) => entry.index),
  }
}

const results = []
for (const scenario of scenarios) {
  let attempt = 0
  let outcome = null
  while (attempt < 3) {
    attempt += 1
    const run = await runOnce(scenario)
    if (run.data.frames.length >= 45 && run.errors.length === 0) {
      outcome = summarize(scenario, run.data, run.nav)
      outcome.attempt = attempt
      break
    }
    console.warn(`retrying ${scenario.name}: frames=${run.data.frames.length}, errors=${run.errors.join('; ')}`)
  }
  assert.ok(outcome, `${scenario.name}: could not capture a clean rAF trace`)
  const expect = scenario.expect
  const directScroll = scenario.directScroll ?? null
  const failures = []
  if (outcome.final.active !== expect.active) failures.push(`active ${outcome.final.active} != ${expect.active}`)
  if (Math.abs(outcome.final.centerDelta) > 1) failures.push(`centerDelta ${outcome.final.centerDelta}`)
  if (outcome.settledAfterLastWheelMs === null || outcome.settledAfterLastWheelMs > 560) failures.push(`settle ${outcome.settledAfterLastWheelMs}ms`)
  if (outcome.rAFIntervalMs.p95 > 45) failures.push(`rAF p95 ${outcome.rAFIntervalMs.p95}ms`)
  if (directScroll === null && outcome.distinctIntermediateWidths < 4) failures.push(`only ${outcome.distinctIntermediateWidths} intermediate widths`)
  if (expect.maxTargetCenter !== undefined && outcome.maxAbsTargetCenterAfterPromotionPx > expect.maxTargetCenter) failures.push(`target centre ${outcome.maxAbsTargetCenterAfterPromotionPx}px > ${expect.maxTargetCenter}px`)
  if (expect.maxScrollStep !== undefined && outcome.maxScrollStepPerFramePx > expect.maxScrollStep) failures.push(`scroll step ${outcome.maxScrollStepPerFramePx}px > ${expect.maxScrollStep}px`)
  if (directScroll === null && outcome.maxScrollStepPerFramePx > 50) failures.push(`scroll step ${outcome.maxScrollStepPerFramePx}px > 50px`)
  if (directScroll === null && outcome.navigate[outcome.navigate.length - 1] !== expect.active) failures.push(`navigate ${JSON.stringify(outcome.navigate)} does not end on ${expect.active}`)
  outcome.pass = failures.length === 0
  outcome.failures = failures
  results.push(outcome)
  console.log(`${outcome.pass ? 'PASS' : 'FAIL'} ${outcome.name} — active=${outcome.final.active} centre=${outcome.final.centerDelta}px settle=${outcome.settledAfterLastWheelMs}ms targetCentre=${outcome.maxAbsTargetCenterAfterPromotionPx}px widths=${outcome.distinctIntermediateWidths} widthStep=${outcome.maxWidthStepPerFramePx}px scrollStep=${outcome.maxScrollStepPerFramePx}px rAFp95=${outcome.rAFIntervalMs.p95}ms${failures.length ? ' — ' + failures.join('; ') : ''}`)
}
const outDir = path.join(root, 'stress/artifacts')
await fs.mkdir(outDir, { recursive: true })
await fs.writeFile(path.join(outDir, 'motion-analysis.json'), JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2), 'utf8')
console.log(`${results.filter((result) => result.pass).length}/${results.length} motion checks passed`)
await browser.close()
await new Promise((resolve) => server.close(resolve))
process.exit(results.every((result) => result.pass) ? 0 : 1)

