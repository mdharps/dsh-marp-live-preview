// Cross-deck real Chromium rendering checks: layout rules and font loading.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createMarpPreviewHandler } from '../lib/api.js'

const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-csscheck-'))
const workspace = path.join(temp, 'workspace')
await fs.cp('stress/workspace', workspace, { recursive: true })
const handler = createMarpPreviewHandler({ getWorkspaces: () => [{ id: 'synthetic', path: workspace }] })
const server = http.createServer(handler)
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const bundledChromium = process.env.LOCALAPPDATA + '/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
const executablePath = process.env.MARP_TEST_CHROME ?? await fs.access(bundledChromium).then(() => bundledChromium).catch(() => undefined)
const browser = await chromium.launch({ headless: true, executablePath })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true })
try {
  const decks = (await (await fetch(`${origin}/api/marp-preview/decks`)).json()).decks
  for (const [index, deck] of decks.entries()) {
    const result = await (await fetch(`${origin}/api/marp-preview/render`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: deck.path }),
    })).json()
    // Authenticated local asset requests resolve relative to each fixture.
    await page.route(`${origin}/preview-check`, (route) => route.fulfill({ contentType: 'text/html', body: result.html }))
    await page.goto(`${origin}/preview-check`)
    await page.unroute(`${origin}/preview-check`)
    const styles = await page.locator('section').evaluateAll((sections) => ({
      count: sections.length,
      background: [...new Set(sections.map((s) => getComputedStyle(s).backgroundColor))],
      color: [...new Set(sections.map((s) => getComputedStyle(s).color))],
      font: [...new Set(sections.map((s) => getComputedStyle(s).fontSize))],
      math: sections.some((s) => s.querySelector('.katex')),
      gridRule: sections.some((s) => s.className.includes('grid-slide') && getComputedStyle(s.querySelector('table')).display === 'grid'),
      questionColumns: sections.some((s) => s.className.includes('donow-three-col') && getComputedStyle(s.querySelector('table')).gridTemplateColumns.split(' ').length === 3),
      imageLoaded: [...document.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0),
      imageCount: document.querySelectorAll('img').length,
    }))
    assert.equal(styles.count, result.slideCount)
    assert.deepEqual(styles.background, ['rgb(246, 241, 232)'])
    assert.deepEqual(styles.color, ['rgb(32, 33, 36)'])
    assert.deepEqual(styles.font, ['29.34px'])
    assert.equal(styles.imageLoaded, true)
    if (deck.name === '01-first-steps.md') assert.equal(styles.gridRule, true)
    if (index === 0) assert.equal(styles.math, true)
    if (index === 0) assert.equal(styles.questionColumns, true)
    console.log(`PASS ${deck.name}: ${styles.count} slides, cream=${styles.background}, KaiTeX=${styles.math}, grid=${styles.gridRule}, images=${styles.imageCount}`)
  }
  console.log("All synthetic decks retain Marp's direct CSS cascade in actual Chromium")
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  await fs.rm(temp, { recursive: true, force: true })
}
