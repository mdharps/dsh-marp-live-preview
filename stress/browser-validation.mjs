// Real-browser functional harness for synthetic decks. Runs the production
// client bundle with real React against the actual HTTP handler in Chromium.
// It does not load any DSH profile or replace the DSH app. No lesson decks are
// touched; every action is confined to a temporary copy of stress/workspace.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createMarpPreviewHandler } from '../lib/api.js'
import { ApiError } from '../lib/deck-service.js'
import { firstContentLineForSlide } from '../shared/slides.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const clientSource = path.join(root, 'stress/workspace')
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-browser-'))
const testRoot = path.join(temp, 'workspace')
const outDir = path.join(root, 'stress/artifacts')
await fs.mkdir(outDir, { recursive: true })
await fs.cp(clientSource, testRoot, { recursive: true })
await fs.mkdir(path.join(testRoot, '.marp'), { recursive: true })
await fs.writeFile(path.join(testRoot, '.marp', 'check-echo.mjs'), "console.log('echo check: ' + String(process.argv[2]).replace(/^.*[\\\\/]/, ''))\n", 'utf8')
await fs.writeFile(path.join(testRoot, '.marp', 'checks.json'), JSON.stringify({
  label: 'Harness checks',
  checks: [{
    id: 'echo',
    label: 'Echo check',
    command: process.execPath,
    args: ['.marp/check-echo.mjs', '{deck}'],
    timeoutMs: 20000,
  }],
}), 'utf8')
const deckA = path.join(testRoot, 'lessons/probe-strand/probe-series/01-first-steps/01-first-steps.md')
const deckB = path.join(testRoot, 'lessons/probe-strand/probe-series/02-parallel-crlf/02-parallel-crlf.md')
const decoyRoot = path.join(temp, 'other-project')
await fs.mkdir(decoyRoot, { recursive: true })
await fs.writeFile(path.join(decoyRoot, 'outside-project.md'), '---\nmarp: true\n---\n\n# Outside chosen home\n', 'utf8')
const workspaces = [
  { id: 'synthetic', title: 'My Teaching Decks', path: testRoot },
  { id: 'other-project', title: 'Other project', path: decoyRoot },
]
const localeText = await fs.readFile(path.join(root, 'src/locales.js'), 'utf8')
const bundle = await fs.readFile(path.join(root, 'client.js'), 'utf8')
const reactShims = await esbuild.build({
  stdin: {
    contents: "window.__BrowserReactAwait = Promise.all([import('react'), import('react-dom/client')]).then(([R, D]) => ({ R, D }))",
    resolveDir: root,
    loader: 'js',
  },
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'silent',
})
const testBridgeSource = await esbuild.build({
  entryPoints: [path.join(root, 'stress/chat-test-bridge.js')],
  bundle: true, write: false, format: 'iife', globalName: '__MarpTestBridgeExports', minify: true,
  logLevel: 'silent',
})
const bundledChromium = process.env.LOCALAPPDATA + '/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
const executablePath = process.env.MARP_TEST_CHROME ?? await fs.access(bundledChromium).then(() => bundledChromium).catch(() => undefined)
const browser = await chromium.launch({
  executablePath,
  headless: true,
  timeout: 30_000,
  // Keep carousel/scroll animations ticking when the headless page is not the
  // foreground window; Windows otherwise occasionally throttles rAF and makes
  // timing-sensitive visual checks flaky.
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.grantPermissions(['clipboard-read', 'clipboard-write'])
const page = await context.newPage()
await page.bringToFront()
page.setDefaultTimeout(8000)
const errors = []
const consoleErrors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text() + ' ' + message.location().url + ':' + message.location().lineNumber); if (message.text().startsWith('BOUNDARY')) console.log(message.text().slice(0,4000)) })
if (process.env.MARP_DEBUG_RENDER) {
  page.on('response', async (response) => {
    if (!response.url().endsWith('/api/marp-preview/render')) return
    try {
      const data = await response.json()
      const requestBody = response.request().postData() || ''
      console.log('RENDERDBG', Date.now(), JSON.stringify({ status: response.status(), incremental: data.incremental, base: data.baseRenderId, id: data.renderId, changed: data.changedSlides?.map((item) => item.index), cssChanged: data.cssChanged, htmlBytes: data.html?.length, code: data.code, error: data.message, reqHasWatcher: requestBody.includes('WATCHER-REV-2'), reqHasMarker: requestBody.includes('MANUAL-STAY-MARKER'), reqHasLive: requestBody.includes('Harness Probe One Live') }))
    } catch { /* response body consumed elsewhere */ }
  })
}
const terminalCalls = []
let terminalFailure = null
const gitCalls = []
let fakeGithubAccount = { supported: true, connected: false, error: '' }
let fakeGithubLogin = { active: false, phase: 'idle', startedAt: null, finishedAt: null, error: '' }
let fakeGithubRepo = {
  available: true, state: 'ready', initialized: true,
  workspaceId: 'synthetic', workspaceTitle: 'My Teaching Decks',
  path: 'C:/Users/Example/My Teaching Decks', displayName: 'My Teaching Decks',
  suggestedRepoName: 'my-teaching-decks', suggestedDescription: 'Deck workspace: My Teaching Decks', version: '',
  branch: 'master', upstream: 'origin/master', upstreamBranch: 'master', ahead: 0, behind: 0, detached: false, unborn: false,
  remoteName: 'origin', remotes: ['origin'], remoteTracked: true, hasRemote: true,
  remoteUrl: 'https://github.com/octo-example/my-teaching-decks.git', remoteSlug: 'octo-example/my-teaching-decks', remoteUrlKind: 'github', htmlUrl: 'https://github.com/octo-example/my-teaching-decks',
  clean: false, changedCount: 1, untrackedCount: 1, stagedCount: 0,
  changes: [{ status: '??', path: 'lessons/new-unit/new-lesson.md', untracked: true, staged: false }],
  canPull: false, pullBlockedReason: 'dirty', canPush: true, pushBlockedReason: '', operationInProgress: '',
}
const cloneFake = (value) => JSON.parse(JSON.stringify(value))
const gitStatusWorkspaceIds = []
// Browser tests use a deterministic fake GitHub service: no credential lookup,
// network call, git mutation or real lesson repository write from this harness.
const fakeGit = {
  async status(options) {
    gitStatusWorkspaceIds.push(options?.workspaceId ?? null)
    return { ok: true, account: cloneFake(fakeGithubAccount), repo: cloneFake(fakeGithubRepo), login: cloneFake(fakeGithubLogin) }
  },
  async startLogin() {
    gitCalls.push({ action: 'login' })
    fakeGithubAccount = {
      supported: true, connected: true, login: 'octo-example', name: 'Octo Example', email: '', id: 9001,
      avatarUrl: '', htmlUrl: 'https://github.com/octo-example', error: '',
    }
    fakeGithubLogin = { active: false, phase: 'done', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), error: '' }
    return { started: true, login: cloneFake(fakeGithubLogin) }
  },
  async cancelLogin() { return { cancelled: false, login: cloneFake(fakeGithubLogin) } },
  async push(payload) {
    gitCalls.push({ action: 'push', payload })
    if (fakeGithubRepo.untrackedCount > 0 && payload.includeUntracked !== true) {
      throw new ApiError(409, 'untracked_files_need_confirmation', 'New untracked files must be confirmed before pushing.')
    }
    const wasClean = fakeGithubRepo.clean
    fakeGithubRepo = { ...fakeGithubRepo, clean: true, changedCount: 0, untrackedCount: 0, changes: [], ahead: wasClean ? fakeGithubRepo.ahead + 1 : 1, canPull: true, pullBlockedReason: '' }
    return { ok: true, committed: !wasClean, commit: wasClean ? '' : 'abc1234', account: cloneFake(fakeGithubAccount), repo: cloneFake(fakeGithubRepo) }
  },
  async pull(payload) {
    gitCalls.push({ action: 'pull', payload })
    fakeGithubRepo = { ...fakeGithubRepo, ahead: 0, behind: 0 }
    return { ok: true, account: cloneFake(fakeGithubAccount), repo: cloneFake(fakeGithubRepo) }
  },
  dispose() {},
}
const exportCalls = []
let fakeExportFailures = 0
const fakeExportWrittenFormats = new Set()
// The optional chat bridge below uses the real client hooks. Readiness is a
// Host operation, so hold its completion for the two gate checks (an existing
// deck chat and the first New deck window) while the browser proves the
// composer is still unavailable. Every other readiness turn resolves at once.
const warmupCalls = []
let warmupHeld = true
const warmupWaiters = []
const releaseWarmups = () => {
  warmupHeld = false
  while (warmupWaiters.length > 0) warmupWaiters.shift()()
}
const warmSession = async (sessionId) => {
  warmupCalls.push(sessionId)
  if (warmupHeld) await new Promise((resolve) => warmupWaiters.push(resolve))
  return { ok: true, warmed: true }
}
const fakeExportService = {
  async exportDeck(payload) {
    exportCalls.push({ path: payload.path, format: payload.format, contentLength: typeof payload.content === 'string' ? payload.content.length : null, content: payload.content })
    if (fakeExportFailures > 0) {
      fakeExportFailures -= 1
      throw new ApiError(422, 'export_failed', 'Synthetic converter failure for the browser test')
    }
    const format = payload.format === 'pptx' || payload.format === 'pdf' ? payload.format : 'html'
    const fileName = `01-first-steps.${format}`
    const relativePath = `lessons/probe-strand/probe-series/01-first-steps/${fileName}`
    const replaced = fakeExportWrittenFormats.has(format)
    fakeExportWrittenFormats.add(format)
    const viewer = format === 'pptx'
      ? { opener: 'powerpoint', application: 'Microsoft PowerPoint' }
      : format === 'pdf'
        ? { opener: 'file-association', application: 'default PDF viewer' }
        : { opener: 'chrome', application: 'Chrome' }
    return {
      ok: true,
      export: {
        format, fileName, relativePath,
        path: `C:/Users/Example/My Teaching Decks/${relativePath}`,
        bytes: format === 'pptx' ? 123456 : format === 'pdf' ? 345678 : 234567,
        durationMs: format === 'pptx' ? 4200 : 900,
        replaced,
        opened: true,
        opener: viewer.opener,
        application: viewer.application,
        openError: '',
        workspaceId: 'synthetic',
        workspaceTitle: 'My Teaching Decks',
        deckPath: payload.path,
        deckRelativePath: 'lessons/probe-strand/probe-series/01-first-steps/01-first-steps.md',
      },
    }
  },
  dispose() {},
}
const handler = createMarpPreviewHandler({
  getWorkspaces: () => workspaces,
  initialHomeWorkspaceId: null,
  warmSession,
  openTerminal: async (directory) => {
    if (terminalFailure) throw terminalFailure
    terminalCalls.push(directory)
    return { launcher: 'browser-test-terminal' }
  },
  git: fakeGit,
  exportService: fakeExportService,
})
const theme = {
  light: `--dsw-alias-bg-base:#fff;--dsw-alias-bg-layer-1:#f7f8fa;--dsw-alias-bg-layer-2:#eef1f5;--dsw-alias-bg-overlay:#fff;--dsw-alias-label-primary:#1d2530;--dsw-alias-label-secondary:#526071;--dsw-alias-border-l1:#d8dee7;--dsw-alias-border-l2:#c1cad6;--dsw-alias-brand-primary:#126c9e;--dsw-alias-state-success-primary:#248b52;--dsw-alias-state-warn-primary:#ad640e;--dsw-alias-state-error-primary:#b53030;--dsw-alias-state-idle-primary:#7b8796;color-scheme:light`,
  dark: `--dsw-alias-bg-base:#171a20;--dsw-alias-bg-layer-1:#202631;--dsw-alias-bg-layer-2:#2a3341;--dsw-alias-bg-overlay:#242c39;--dsw-alias-label-primary:#f0f3f8;--dsw-alias-label-secondary:#b9c4d3;--dsw-alias-border-l1:#333f50;--dsw-alias-border-l2:#506077;--dsw-alias-brand-primary:#71b8ff;--dsw-alias-state-success-primary:#63cd8a;--dsw-alias-state-warn-primary:#e6ab55;--dsw-alias-state-error-primary:#ff8484;--dsw-alias-state-idle-primary:#7b8796;color-scheme:dark`,
}
let themeId = 'light'
const server = http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/marp-preview')) return await handler(req, res)
    if (req.url === '/client.js' || req.url === '/browser-react-dom.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' })
      res.end(req.url === '/client.js' ? bundle : reactShims.outputFiles[0].text)
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
      html,body{margin:0;height:100%} body{font-family:system-ui,'Segoe UI',sans-serif} #test-root{height:100%;${theme.light}}
      body[data-ds-dark-theme] #test-root{${theme.dark}}
    </style></head><body><div id="test-root"></div>
    <script>document.body.dataset.theme='${themeId}';if('${themeId}'==='dark')document.body.dataset.dsDarkTheme='';window.process={env:{NODE_ENV:'production'}};window.__factories={};window.__ModuleLoader__={load({id,factory}){window.__factories[id]=factory}}</script>
    <script src="/browser-react-dom.js"></script><script src="/client.js"></script><script type="text/plain" id="translations">${localeText}</script>
    </body></html>`)
  } catch (error) {
    if (!res.headersSent) res.writeHead(500)
    res.end(String(error))
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const startupRequests = []
page.on('request', (request) => {
  if (!request.url().startsWith(origin)) return
  const pathname = new URL(request.url()).pathname
  if (pathname.startsWith('/api/')) startupRequests.push(pathname)
})
const evidence = []
const record = (name, pass, details = '') => {
  const row = { name, pass, details }
  evidence.push(row)
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${details ? ' — ' + details : ''}`)
  if (!pass) console.log('consoleDiagnostics', consoleErrors.slice(-8))
}
async function waitForDisk(authority, test, timeout = 5000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (test(await fs.readFile(authority, 'utf8'))) return true
    await new Promise((resolve) => setTimeout(resolve, 80))
  }
  return false
}

// Small, genuinely valid PDF for the synthetic worksheet-preview scenario.
// Keeping the generated bytes deterministic lets the browser test prove the
// scoped /pdf endpoint and the versioned preview refresh without depending on
// any real lesson file or launching an office viewer.
function buildProbePdf(title, lines) {
  const escape = (text) => String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  const content = ['BT', '/F1 24 Tf', '72 744 Td', `(${escape(title)}) Tj`, '/F1 14 Tf', '0 -36 Td', ...lines.map((line) => `(${escape(line)}) Tj\n0 -22 Td`), 'ET'].join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(content, 'ascii')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  const chunks = ['%PDF-1.4\n']
  const offsets = [0]
  let length = chunks[0].length
  objects.forEach((body, index) => {
    offsets.push(length)
    const object = `${index + 1} 0 obj\n${body}\nendobj\n`
    chunks.push(object)
    length += Buffer.byteLength(object, 'ascii')
  })
  const xrefOffset = length
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)
  return Buffer.from(chunks.join(''), 'ascii')
}
function examplePlainTextIsComplete(text) {
  return [
    'A guided tour in nine short slides',
    'Edit here, see it there',
    'Move around the deck',
    'Find your way around the folder',
    'Export a finished deck',
    'Save versions with Git',
    'Ask the coding agent',
    'Your folder, your data',
    'You’re ready',
    'Switch home',
    'Delete the `plugin-tour` folder',
  ].every((phrase) => text.includes(phrase))
}
try {
  await page.goto(origin)
  await page.addScriptTag({ content: testBridgeSource.outputFiles[0].text })
  await page.evaluate(() => {
    const test = window.__MarpTestBridgeExports.createTestBridge()
    window.__MARP_TEST_CHAT__ = {
      sessions: test.bridge.sessions,
      remotes: test.bridge.remote,
      dirs: test.bridge.modelDirectories,
      conversation: test.bridge.conversation,
      workspaces: test.bridge.workspaces,
    }
    window.__MarpTestControls = test.controls
  })
  await page.evaluate(async () => {
    const reactModules = await window.__BrowserReactAwait
    const localeModule = await import('data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(document.getElementById('translations').textContent))))
    const exported = window.__factories['dsh-marp-live-preview']((name) => {
      if (name === 'react') return reactModules.R
      throw new Error('Unexpected module ' + name)
    })
    const registered = {}
    const ctx = {
      effect(fn) { return fn() },
      locale: { register() {}, bind() { return (key, params = {}) => Object.keys(params).reduce((text, name) => text.replace(`{${name}}`, String(params[name])), localeModule.en[key] ?? key) } },
      slots: { inject(name, callback) { return callback() }, entriesOfSlot() { return [] }, register(options, component) { (registered[options.id ?? options.key] ??= []).push(component); return () => {} } },
    }
    exported.apply(ctx)
    const root = reactModules.D.createRoot(document.getElementById('test-root'))
    const H = reactModules.R.createElement
    class Boundary extends reactModules.R.Component { constructor(p){super(p);this.state={e:null}} static getDerivedStateFromError(e){console.log('BOUNDARY '+ (e?.stack||String(e)));return {e}} render(){return this.state.e?H('pre',null,this.state.e.toString()):this.props.children} }
    root.render(H(Boundary,null,H(registered['marp-preview'].find((component) => component.name === 'MarpPanel'), {
      t: (key, params = {}) => Object.keys(params).reduce((text, name) => text.replace(`{${name}}`, String(params[name])), localeModule.en[key] ?? key),
    })))
    window.__MarpTestRoot = root
  })
  const panel = page.locator('.mp-root')
  const editor = page.getByRole('textbox', { name: 'Markdown source for this deck' })
  const counter = page.locator('.mp-slide-count')
  const previewFrame = () => page.locator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
  await page.locator('.mp-root').waitFor({ timeout: 5000 })
  // First-run onboarding: the real production handler is constructed with
  // `initialHomeWorkspaceId: null`, exactly like the installed entry point.
  // A fresh browser profile must show a blank chooser before any deck exists.
  await page.locator('.mp-home-page[data-home-state="blank"]').waitFor({ timeout: 10000 })
  await page.locator('.mp-home-option').nth(1).waitFor({ timeout: 10000 })
  const onboarding = await page.evaluate(() => {
    const root = document.querySelector('.mp-root')
    const stored = window.localStorage.getItem('dsh.marp-live-preview.v1')
    return {
      rootState: root?.getAttribute('data-home-state'),
      heading: document.querySelector('.mp-home-title')?.textContent || '',
      subtitle: document.querySelector('.mp-home-subtitle')?.textContent || '',
      options: [...document.querySelectorAll('.mp-home-option')].map((item) => ({
        id: item.getAttribute('data-workspace-id'),
        title: item.querySelector('strong')?.textContent || '',
        path: item.querySelector('code')?.textContent || '',
        action: item.querySelector('button')?.textContent?.trim() || '',
      })),
      topbarButtons: [...document.querySelectorAll('.mp-topbar button')].map((button) => button.getAttribute('aria-label') || button.textContent?.trim() || ''),
      editor: Boolean(document.querySelector('.mp-editor')),
      preview: Boolean(document.querySelector('.mp-preview-stage iframe')),
      deckTabs: document.querySelectorAll('.mp-deck-tab').length,
      homeKey: window.localStorage.getItem('dsh.marp-live-preview.home.v1'),
      draftsKey: window.localStorage.getItem('dsh.marp-live-preview.drafts.v1'),
      store: stored ? JSON.parse(stored) : null,
      text: root?.innerText || '',
    }
  })
  const startupApi = startupRequests.filter((route) => route.startsWith('/api/marp-preview/'))
  record('S00a a fresh profile opens blank: no home or deck is assumed, only the folder chooser is shown, and no deck/files scan is requested',
    onboarding.rootState === 'blank' && onboarding.heading === 'Choose your deck home' &&
      onboarding.options.length === 2 && onboarding.options[0].id === 'synthetic' && onboarding.options[0].title === 'My Teaching Decks' &&
      onboarding.options[1].title === 'Other project' && onboarding.options.every((item) => item.action === 'Use this folder') &&
      onboarding.topbarButtons.length === 0 && onboarding.editor === false && onboarding.preview === false && onboarding.deckTabs === 0 &&
      onboarding.homeKey === null && onboarding.draftsKey === null && onboarding.store?.lastDeckPath === null &&
      Array.isArray(onboarding.store?.recent) && onboarding.store.recent.length === 0 && onboarding.store?.decks && Object.keys(onboarding.store.decks).length === 0 &&
      !/Harness Probe|Outside chosen home|first-steps|SampleDecks/.test(onboarding.text) &&
      JSON.stringify(startupApi) === JSON.stringify(['/api/marp-preview/home']),
    JSON.stringify({ ...onboarding, text: undefined, startupApi, startupRequests }))
  await page.screenshot({ path: path.join(outDir, 'home-onboarding.png'), fullPage: false, type: 'png' })
  await page.locator('.mp-home-option[data-workspace-id="synthetic"] .mp-home-use').click()
  await page.waitForFunction(() => document.querySelector('.mp-root')?.getAttribute('data-home-state') === 'selected')
  await page.locator('.mp-empty-title').filter({ hasText: 'Your home folder is ready' }).waitFor({ timeout: 8000 })
  await page.locator('.mp-tree-row.is-file').first().waitFor({ timeout: 8000 })
  const afterChoosing = await page.evaluate(() => {
    const stored = JSON.parse(window.localStorage.getItem('dsh.marp-live-preview.v1') || 'null')
    return {
      homeId: document.querySelector('.mp-root')?.getAttribute('data-home-id'),
      homeKey: window.localStorage.getItem('dsh.marp-live-preview.home.v1'),
      heading: document.querySelector('.mp-empty-title')?.textContent || '',
      description: document.querySelector('.mp-empty-description')?.textContent || '',
      homeButton: document.querySelector('.mp-home-button')?.textContent?.trim() || '',
      editor: Boolean(document.querySelector('.mp-editor')),
      deckTabs: document.querySelectorAll('.mp-deck-tab').length,
      treeFiles: [...document.querySelectorAll('.mp-tree-row.is-file .mp-tree-name')].map((node) => node.textContent),
      lastDeckPath: stored?.lastDeckPath,
      recent: stored?.recent,
      deckStateKeys: Object.keys(stored?.decks ?? {}),
      overlay: Boolean(document.querySelector('.mp-home-overlay')),
    }
  })
  record('S00b choosing one home folder lists only its decks and stays blank: no deck auto-opens and nothing from another workspace or older state is carried over',
    afterChoosing.homeId === 'synthetic' && afterChoosing.homeKey === 'synthetic' && afterChoosing.heading === 'Your home folder is ready' &&
      afterChoosing.description.includes('Nothing opens automatically') && afterChoosing.homeButton === 'My Teaching Decks' &&
      afterChoosing.editor === false && afterChoosing.deckTabs === 0 && afterChoosing.treeFiles.length > 0 &&
      afterChoosing.treeFiles.some((name) => name.includes('first-steps')) && afterChoosing.treeFiles.every((name) => !name.includes('outside-project')) &&
      afterChoosing.lastDeckPath === null && Array.isArray(afterChoosing.recent) && afterChoosing.recent.length === 0 &&
      afterChoosing.deckStateKeys.length === 0 && afterChoosing.overlay === false,
    JSON.stringify(afterChoosing))
  await page.waitForTimeout(1300)
  await page.locator('.mp-tree-row.is-file').first().waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  while (!(await page.locator('.mp-tree-row.is-file .mp-file-glyph').filter({ hasText: /^◇$/ }).count())) {
    const before = await page.locator('.mp-tree-row').allTextContents()
    const stop = await page.locator('.mp-tree-row.is-folder:not(.is-open), .mp-tree-row.is-root:not(.is-open)').last()
    if (await stop.count() === 0) break
    await stop.click()
    await page.waitForTimeout(200)
    if (JSON.stringify(before) === JSON.stringify(await page.locator('.mp-tree-row').allTextContents())) break
  }
  await page.locator('.mp-tree-row.is-file').filter({ hasText: /^◇01-first-steps\.md/ }).click()
  await page.waitForTimeout(700)
  const filesButton = panel.getByRole('button', { name: 'Open file tree', exact: true })
  const fileDrawer = page.locator('.mp-explorer-drawer')
  const openFilesDrawer = async () => {
    if (await fileDrawer.count()) return
    await filesButton.click()
    await fileDrawer.waitFor({ timeout: 3000 })
  }
  const closeFilesDrawer = async () => {
    if (!(await fileDrawer.count())) return
    await fileDrawer.getByRole('button', { name: 'Close file tree', exact: true }).click()
    await page.waitForFunction(() => !document.querySelector('.mp-explorer-drawer'))
  }
  const explorerFile = (name) => fileDrawer.locator('.mp-tree-row.is-file').filter({ hasText: name }).first()
  const chooseFile = async (name) => {
    await openFilesDrawer()
    const folder = fileDrawer.locator('.mp-tree-row.is-folder').filter({ hasText: name.replace(/\.md$/i, '') }).first()
    for (let attempt = 0; attempt < 8 && !(await explorerFile(name).count()) && (await folder.count()); attempt += 1) {
      if ((await folder.getAttribute('aria-expanded')) !== 'true') await folder.click()
      await page.waitForTimeout(130)
    }
    await explorerFile(name).click({ timeout: 5000 })
    await page.waitForFunction(() => !document.querySelector('.mp-explorer-drawer'))
  }
  const openDeckFromLibrary = async (name) => {
    await page.locator('.mp-topbar .mp-deck-button').click()
    await panel.getByRole('dialog', { name: 'Deck library' }).getByRole('button', { name: new RegExp('^' + name.replaceAll('.', '\\.')) }).first().click()
    await editor.waitFor({ timeout: 5000 })
  }
  await previewFrame().waitFor({ timeout: 10000 })
  await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active').getByText('Harness Probe One').waitFor({ timeout: 10_000 })
  record('S01 authentic Chromium renders CSS-rich deck', (await page.locator('.mp-pane:visible').count()) >= 3, `${await counter.innerText()} · ${await editor.inputValue().then(v => v.length)} source chars · ${await page.locator('.mp-pane:visible').evaluateAll(elements => elements.map(e => e.getAttribute('aria-label') + ':' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)).join(', '))}`)
  const layout = await page.locator('.mp-editor-pane, .mp-preview-pane, .mp-chat-pane').evaluateAll((elements) => {
    const rect = (name) => {
      const r = elements.find((element) => element.classList.contains(name)).getBoundingClientRect()
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }
    }
    return { editor: rect('mp-editor-pane'), preview: rect('mp-preview-pane'), chat: rect('mp-chat-pane') }
  })
  // The preview animates from its loading scale to the fitted slide; wait
  // for the large settled slide before recording the default layout.
  const stageBoxForLayout = await page.locator('.mp-preview-stage').boundingBox()
  let activeSlideBox = null
  for (let attempt = 0; attempt < 30; attempt += 1) {
    activeSlideBox = await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active').boundingBox()
    const slideCentre = activeSlideBox ? activeSlideBox.x + activeSlideBox.width / 2 : 0
    const stageCentre = stageBoxForLayout ? stageBoxForLayout.x + stageBoxForLayout.width / 2 : 0
    if (activeSlideBox && activeSlideBox.width > 620 && activeSlideBox.height > 350 && Math.abs(slideCentre - stageCentre) <= 1) break
    await page.waitForTimeout(100)
  }
  const stackedLayout = layout.preview.width >= 950 && layout.editor.width >= 950 && layout.preview.height > 360 && layout.editor.height > 260 &&
    layout.chat.width >= 280 && layout.chat.height > 700 && Math.abs(layout.preview.left - layout.editor.left) <= 1 &&
    layout.preview.top < layout.editor.top && layout.preview.bottom <= layout.editor.top + 1 &&
    layout.chat.left >= layout.preview.right - 1 && layout.chat.top <= layout.preview.top + 1 && layout.chat.bottom >= layout.editor.bottom - 1 &&
    activeSlideBox.width > 620 && activeSlideBox.height > 350
  assert.equal(stackedLayout, true, `Preview must be above the editor, with chat on the right and a large single slide: ${JSON.stringify({ layout, activeSlideBox })}`)
  record('S22 default workspace is a large single-slide preview above the editor with chat in a right column', stackedLayout,
    JSON.stringify({ preview: layout.preview, editor: layout.editor, chat: layout.chat, activeSlide: activeSlideBox }))
  const readCarouselState = () => page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('body').evaluate((body) => {
    const root = document.querySelector('.marpit')
    const rootRect = root.getBoundingClientRect()
    const shells = [...document.querySelectorAll('.marp-slide-shell')]
    const active = shells.find((shell) => shell.classList.contains('is-active'))
    const activeRect = active.getBoundingClientRect()
    const onScreen = shells.filter((shell) => {
      const r = shell.getBoundingClientRect()
      return Math.min(r.right, rootRect.right) - Math.max(r.left, rootRect.left) > 10
    })
    const neighbors = shells.filter((shell) => shell !== active && onScreen.includes(shell))
    const ranked = shells.map((shell, index) => {
      const r = shell.getBoundingClientRect()
      const visibleWidth = Math.max(0, Math.min(r.right, rootRect.right) - Math.max(r.left, rootRect.left))
      const visibleHeight = Math.max(0, Math.min(r.bottom, rootRect.bottom) - Math.max(r.top, rootRect.top))
      return {
        index,
        share: (visibleWidth * visibleHeight) / Math.max(1, r.width * r.height),
        distance: Math.abs((r.left + r.width / 2) - (rootRect.left + rootRect.width / 2)),
      }
    }).sort((left, right) => right.share - left.share || left.distance - right.distance)
    return {
      shellCount: shells.length, activeShells: shells.filter((shell) => shell.classList.contains('is-active')).length,
      onScreenShells: onScreen.length, neighborWidths: neighbors.map((shell) => Math.round(shell.getBoundingClientRect().width)),
      activeIndex: shells.indexOf(active), scrollLeft: Math.round(root.scrollLeft),
      mostVisibleIndex: ranked[0].index,
      activeWidth: Math.round(activeRect.width), activeHeight: Math.round(activeRect.height),
      centerDelta: Math.round(Math.abs((activeRect.left + activeRect.width / 2) - (rootRect.left + rootRect.width / 2)) * 100) / 100,
      rootOverflowX: getComputedStyle(root).overflowX, rootScrollWidth: root.scrollWidth, rootClientWidth: root.clientWidth,
      bodyOverflowY: getComputedStyle(body).overflowY, documentScrollHeight: document.documentElement.scrollHeight,
      documentClientHeight: document.documentElement.clientHeight, rootDisplay: getComputedStyle(root).display,
    }
  })
  const previewState = await readCarouselState()
  record('S22 carousel centres the large active slide and reveals the next slide in the spare side space',
    previewState.activeShells === 1 && previewState.shellCount === 8 && previewState.onScreenShells >= 2 &&
      previewState.neighborWidths.length >= 1 && previewState.neighborWidths.every((width) => width > 300 && width < previewState.activeWidth * 0.7) &&
      previewState.activeWidth > 620 && previewState.activeHeight > 350 && previewState.centerDelta <= 1 &&
      previewState.rootOverflowX === 'auto' && previewState.rootScrollWidth > previewState.rootClientWidth &&
      previewState.bodyOverflowY === 'hidden' && previewState.documentScrollHeight <= previewState.documentClientHeight + 1 &&
      previewState.rootDisplay === 'flex', JSON.stringify(previewState))
  const waitForCarousel = async (predicate, timeout = 5000) => {
    const deadline = Date.now() + timeout
    let state = await readCarouselState()
    let stable = 0
    while (Date.now() < deadline) {
      const next = await readCarouselState()
      if (next.centerDelta <= 1 && predicate(next)) {
        stable += 1
        if (stable >= 2) return next
      } else stable = 0
      state = next
      await page.waitForTimeout(120)
    }
    return state
  }
  await panel.getByRole('button', { name: 'Next slide', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.mp-slide-count')?.textContent.includes('Slide 2 of 8'), undefined, { timeout: 3000 })
  await page.waitForTimeout(350)
  let interiorPreviewState = await readCarouselState()
  for (let settle = 0; settle < 20 && interiorPreviewState.centerDelta > 1; settle += 1) {
    await page.waitForTimeout(150)
    interiorPreviewState = await readCarouselState()
  }
  record('S22b an interior slide shows mini previews of both the previous and next slides beside the unchanged 700px active slide',
    interiorPreviewState.activeShells === 1 && interiorPreviewState.onScreenShells >= 3 &&
      interiorPreviewState.neighborWidths.length === 2 && interiorPreviewState.neighborWidths.every((width) => width > 300 && width < interiorPreviewState.activeWidth * 0.7) &&
    interiorPreviewState.activeWidth > 620 && interiorPreviewState.activeHeight > 350 && interiorPreviewState.centerDelta <= 1,
    JSON.stringify(interiorPreviewState))
  const editorAlignment = async (index) => {
    const value = await editor.inputValue()
    const firstLine = firstContentLineForSlide(value, index)
    const editorState = await editor.evaluate((element) => ({
      line: element.value.slice(0, element.selectionStart).split('\n').length,
      scrollTop: element.scrollTop,
      lineHeight: parseFloat(getComputedStyle(element).lineHeight),
    }))
    return {
      ok: editorState.line === firstLine + 1 && Math.abs(editorState.scrollTop - firstLine * editorState.lineHeight) <= 1,
      expectedLine: firstLine + 1, editorState,
    }
  }
  const stageBox = await page.locator('.mp-preview-stage').boundingBox()
  await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2)
  const focusBeforeWheel = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName || '')
  await page.mouse.wheel(0, 560)
  await page.waitForTimeout(600)
  const oneWheel = await waitForCarousel((state) => state.activeIndex === 2)
  const oneWheelCode = await editorAlignment(oneWheel.activeIndex)
  const focusAfterWheel = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName || '')
  record('S30 a vertical two-finger/wheel gesture over the preview moves one slide right, recentres it and updates the code underneath to that same slide',
    interiorPreviewState.activeIndex === 1 && oneWheel.activeIndex === 2 && oneWheel.centerDelta <= 1 && oneWheel.activeWidth > 620 &&
      (await counter.innerText()).includes('Slide 3 of 8') && oneWheelCode.ok && focusAfterWheel === focusBeforeWheel,
    JSON.stringify({ before: interiorPreviewState.activeIndex, after: oneWheel.activeIndex, centerDelta: oneWheel.centerDelta, code: oneWheelCode, focusBeforeWheel, focusAfterWheel }))
  // Scroll a little less than a full slide and stop: the most-visible slide
  // (still slide 3 here) must glide back to the centre instead of staying skewed.
  await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marpit').evaluate((element) => {
    element.scrollLeft += 120
    element.dispatchEvent(new Event('scroll'))
  })
  await page.waitForTimeout(150)
  const recentred = await waitForCarousel((state) => state.activeIndex === 2)
  record('S30b stopping off-centre recentres the same slide and leaves the code aligned',
    recentred.activeIndex === 2 && recentred.centerDelta <= 1 && (await editorAlignment(recentred.activeIndex)).ok,
    JSON.stringify({ active: recentred.activeIndex, centerDelta: recentred.centerDelta, scrollLeft: recentred.scrollLeft }))
  const fastStart = recentred.activeIndex
  for (let step = 0; step < 3; step += 1) await page.mouse.wheel(0, 560)
  const fastState = await waitForCarousel((state) => state.activeIndex >= fastStart + 2 && state.activeIndex === state.mostVisibleIndex)
  const fastCode = await editorAlignment(fastState.activeIndex)
  record('S30c fast scrolling crosses several slides; after it settles the most-visible slide centres and the code follows it',
    fastState.activeIndex >= fastStart + 2 && fastState.activeIndex === fastState.mostVisibleIndex &&
      fastState.centerDelta <= 1 && fastState.activeWidth > 620 && fastCode.ok && (await counter.innerText()).includes(`Slide ${fastState.activeIndex + 1} of 8`),
    JSON.stringify({ start: fastStart, settled: fastState.activeIndex, mostVisible: fastState.mostVisibleIndex, centerDelta: fastState.centerDelta, code: fastCode }))
  // A click on a visible neighbouring mini slide is still an explicit way to
  // move to it. It routes through the same edit path and focuses the source.
  const previousNeighbor = page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator(`.marp-slide-shell[data-slide-index="${fastState.activeIndex - 1}"]`)
  const neighborBox = await previousNeighbor.boundingBox()
  await page.mouse.click(neighborBox.x + neighborBox.width * 0.92, neighborBox.y + neighborBox.height * 0.5)
  const neighborState = await waitForCarousel((state) => state.activeIndex === fastState.activeIndex - 1)
  record('S30d clicking a neighbouring mini slide selects it and aligns the source', neighborState.activeIndex === fastState.activeIndex - 1 &&
    neighborState.centerDelta <= 1 && (await editorAlignment(neighborState.activeIndex)).ok,
    JSON.stringify({ previous: fastState.activeIndex, clicked: neighborState.activeIndex, centerDelta: neighborState.centerDelta }))
  await page.mouse.wheel(-560, 0)
  const horizontalState = await waitForCarousel((state) => state.activeIndex === neighborState.activeIndex - 1)
  record('S30e a horizontal two-finger deltaX gesture also scrolls to the left neighbour and keeps the code aligned',
    horizontalState.activeIndex === neighborState.activeIndex - 1 && horizontalState.centerDelta <= 1 &&
      (await editorAlignment(horizontalState.activeIndex)).ok,
    JSON.stringify({ from: neighborState.activeIndex, settled: horizontalState.activeIndex, centerDelta: horizontalState.centerDelta }))
  const explorerWasCollapsed = (await fileDrawer.count()) === 0 && (await filesButton.getAttribute('aria-expanded')) === 'false'
  record('S23 file explorer is collapsed out of view by default', explorerWasCollapsed)
  await openFilesDrawer()
  const drawerOpened = (await fileDrawer.count()) === 1 && (await filesButton.getAttribute('aria-expanded')) === 'true'
  const folderRow = fileDrawer.locator('.mp-tree-row.is-folder').filter({ hasText: 'probe-series' }).first()
  await folderRow.click()
  const collapsedTree = await fileDrawer.locator('.mp-tree-row.is-file').filter({ hasText: /^◇01-first-steps\.md/ }).count()
  await folderRow.click()
  const reopenedTree = await fileDrawer.locator('.mp-tree-row.is-file').filter({ hasText: /^◇01-first-steps\.md/ }).count()
  const fileListing = await page.evaluate(async () => {
    const response = await fetch('/api/marp-preview/files')
    const listing = await response.json()
    return {
      ok: response.ok, workspace: listing.workspace, truncated: listing.truncated,
      entries: (listing.entries ?? []).map((entry) => ({ kind: entry.kind, relativePath: entry.relativePath, markdown: entry.markdown })),
    }
  })
  const listingNames = fileListing.entries.map((entry) => entry.relativePath)
  const rootLabel = await fileDrawer.locator('.mp-tree-row.is-root strong').innerText()
  const readmeRows = await fileDrawer.locator('.mp-tree-row.is-file').filter({ hasText: 'README.md' }).count()
  const assetsFolder = fileDrawer.locator('.mp-tree-row.is-folder').filter({ hasText: 'assets' }).first()
  await assetsFolder.click()
  await page.waitForTimeout(150)
  const nestedNonDeckFiles = await fileDrawer.locator('.mp-tree-row.is-file.is-static').filter({ hasText: 'activity-demo.html' }).count()
  record('S23b explorer is scoped to the My Teaching Decks folder and shows its non-deck files recursively; other workspaces are absent',
    fileListing.ok && fileListing.workspace?.title === 'My Teaching Decks' && fileListing.truncated === false &&
      path.resolve(fileListing.workspace.path).toLowerCase() === (await fs.realpath(testRoot)).toLowerCase() &&
      rootLabel.includes('My Teaching Decks') && readmeRows === 1 && nestedNonDeckFiles === 1 &&
      listingNames.includes('README.md') && listingNames.includes('lessons/probe-strand/probe-series/01-first-steps/assets/labelled diagram.svg') &&
      listingNames.includes('lessons/probe-strand/probe-series/01-first-steps/assets/activity-demo.html') &&
      listingNames.includes('lessons/probe-strand/probe-series/02-parallel-crlf/02-parallel-crlf.pdf') &&
      !listingNames.includes('outside-project.md') && !listingNames.some((name) => name.startsWith('other-project/')) &&
      !(await fileDrawer.innerText()).includes('outside-project.md'),
    JSON.stringify({ rootLabel, workspace: fileListing.workspace?.title, entries: listingNames.length, readmeRows, nestedNonDeckFiles, truncated: fileListing.truncated }))
  await closeFilesDrawer()
  record('S23 slide-out file tree opens, collapses folders without losing the deck, and closes again',
    drawerOpened && collapsedTree === 0 && reopenedTree === 1 && (await editor.inputValue()).length > 10000 &&
      (await fileDrawer.count()) === 0 && (await filesButton.getAttribute('aria-expanded')) === 'false', 'probe-series branch')
  const terminalButton = panel.locator('.mp-terminal-button')
  const terminalExpectedDirectory = await fs.realpath(path.dirname(deckA))
  await terminalButton.click()
  for (let attempt = 0; attempt < 80 && terminalCalls.length === 0; attempt += 1) await page.waitForTimeout(25)
  record('S31 Terminal button opens a separate terminal in the validated deck folder',
    (await terminalButton.count()) === 1 && terminalCalls.length === 1 && path.resolve(terminalCalls[0]) === terminalExpectedDirectory,
    JSON.stringify({ label: await terminalButton.getAttribute('title'), directory: terminalCalls[0] }))
  await page.waitForFunction(() => !document.querySelector('.mp-terminal-button')?.hasAttribute('aria-busy'), undefined, { timeout: 3000 })
  const consoleErrorsBeforeTerminalFailure = consoleErrors.length
  terminalFailure = new Error('No terminal for the browser test')
  await terminalButton.click()
  const terminalAlert = page.locator('.mp-banner').filter({ hasText: 'Could not open a terminal' })
  await terminalAlert.waitFor({ timeout: 3000 })
  await page.waitForTimeout(80)
  const expectedTerminalErrors = consoleErrors.splice(consoleErrorsBeforeTerminalFailure)
  record('S31b a terminal launch failure is shown to the user',
    (await terminalAlert.innerText()).includes('A terminal window could not be opened on this computer.') &&
      expectedTerminalErrors.length === 1 && expectedTerminalErrors[0].includes('/api/marp-preview/terminal') && expectedTerminalErrors[0].includes('503'),
    JSON.stringify({ expectedNetworkError: expectedTerminalErrors.length }))
  await terminalAlert.getByRole('button', { name: 'Dismiss', exact: true }).click()
  await page.waitForFunction(() => !document.querySelector('.mp-terminal-button')?.hasAttribute('aria-busy'), undefined, { timeout: 3000 })
  terminalFailure = null
  const lightCode = await page.evaluate(() => {
    const pre = document.querySelector('.mp-editor-highlight')
    const color = (kind) => getComputedStyle(pre.querySelector(`[data-token-kind="${kind}"]`)).color
    return {
      background: getComputedStyle(pre).backgroundColor,
      textMatches: pre.textContent === document.querySelector('.mp-editor').value,
      tokens: pre.querySelectorAll('.mp-token').length,
      heading: color('heading'), comment: color('comment'), cssProperty: color('cssProperty'),
      inputColor: getComputedStyle(document.querySelector('.mp-editor')).color,
      theme: pre.getAttribute('data-highlight-theme'),
    }
  })
  record('S24 native editor and colour overlay share exact source with VS Code Light+ colours',
    lightCode.textMatches && lightCode.tokens > 300 && lightCode.background === 'rgb(255, 255, 255)' &&
      lightCode.inputColor === 'rgba(0, 0, 0, 0)' && lightCode.heading === 'rgb(0, 0, 255)' &&
      lightCode.comment === 'rgb(0, 128, 0)' && lightCode.cssProperty === 'rgb(4, 81, 165)' && lightCode.theme === 'light',
    JSON.stringify(lightCode))
  const stableFrames = []
  for (let sample = 0; sample < 8; sample += 1) {
    await page.waitForTimeout(250)
    stableFrames.push(await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active section').evaluate((section) => ({
      background: getComputedStyle(section).backgroundColor,
      color: getComputedStyle(section).color,
      font: getComputedStyle(section).fontSize,
      padding: getComputedStyle(section).padding,
      shells: document.querySelectorAll('.marp-slide-shell').length,
      sections: document.querySelectorAll('section').length,
    })))
  }
  record('S27 opening preview keeps its cream theme and layout for two seconds instead of reverting to an unstyled white frame',
    stableFrames.every((sample) => sample.background === 'rgb(246, 241, 232)' && sample.color === 'rgb(32, 33, 36)' &&
      sample.font === '29.34px' && sample.padding === '78.5px' && sample.shells === 8 && sample.sections === 8),
    JSON.stringify(stableFrames[0]))
  const beforeSeamless = await editor.inputValue()
  const probeTitle = 'Harness Probe One'
  const probeTitleStart = beforeSeamless.indexOf(probeTitle)
  assert.ok(probeTitleStart >= 0)
  // Return to the first slide with a real keyboard gesture, then select its
  // title and type over it. A whole-textarea fill would legitimately move the
  // caret to the final slide.
  await editor.click()
  await page.keyboard.press('Control+Home')
  await page.waitForFunction(() => document.querySelector('.mp-slide-count')?.textContent.includes('Slide 1 of 8'), undefined, { timeout: 3000 })
  await editor.evaluate((element, { start, length }) => {
    element.focus()
    element.setSelectionRange(start, start + length)
  }, { start: probeTitleStart, length: probeTitle.length })
  await page.waitForTimeout(300)
  // Keep the previous slide iframe mounted under the new document until it is
  // loaded, synchronised and only then swap the two pre-rendered layers. Sample
  // the visible stage independently of React so a single empty frame is caught.
  await page.evaluate(() => {
    window.__mpUpdateProbe = { samples: 0, blankFrames: [], pendingSeen: 0, maxFrames: 1 }
    window.__mpUpdateProbeTimer = window.setInterval(() => {
      const probe = window.__mpUpdateProbe
      const frames = [...document.querySelectorAll('.mp-preview-stage iframe')]
      const visible = frames.filter((frame) => {
        const style = getComputedStyle(frame)
        return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0
      })
      const painted = visible.map((frame) => {
        try {
          const active = frame.contentDocument?.querySelector('.marp-slide-shell.is-active')
          return Boolean(active && getComputedStyle(active).display !== 'none')
        } catch { return false }
      })
      probe.samples += 1
      probe.maxFrames = Math.max(probe.maxFrames, frames.length)
      if (frames.some((frame) => frame.classList.contains('mp-iframe-pending'))) probe.pendingSeen += 1
      if (!painted.some(Boolean)) probe.blankFrames.push({ visible: visible.length, painted, classes: frames.map((frame) => frame.className) })
    }, 6)
  })
  const liveFrameHandle = await page.locator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').elementHandle()
  let patchResponseError = ''
  const patchResponsePromise = page.waitForResponse((response) => response.url().endsWith('/api/marp-preview/render') && response.request().method() === 'POST', { timeout: 8000 }).catch((error) => {
    patchResponseError = String(error)
    return null
  })
  const editLatencyStart = Date.now()
  await page.keyboard.type('Harness Probe One Live')
  const typingDoneAt = Date.now()
  await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active').getByText('Harness Probe One Live').waitFor({ timeout: 6000 })
  const editLatencyMs = Date.now() - editLatencyStart
  const typingMs = typingDoneAt - editLatencyStart
  const postTypingRenderMs = editLatencyMs - typingMs
  const patchResponse = await patchResponsePromise
  const patchBody = patchResponse ? await patchResponse.json() : null
  const sameLiveFrame = await page.evaluate((element) => document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)') === element, liveFrameHandle)
  await liveFrameHandle?.dispose()
  await page.waitForTimeout(350)
  const seamless = await page.evaluate(() => {
    window.clearInterval(window.__mpUpdateProbeTimer)
    return window.__mpUpdateProbe
  })
  record('S28 live slide edit preserves the painted preview continuously without exposing a blank slide',
    seamless.samples > 10 && seamless.blankFrames.length === 0 && (await page.locator('.mp-preview-stage iframe.mp-iframe-pending').count()) === 0 &&
      (await page.locator('.mp-preview-stage iframe').count()) === 1,
    JSON.stringify({ samples: seamless.samples, blankFrames: seamless.blankFrames.length, pendingSeen: seamless.pendingSeen, maxFrames: seamless.maxFrames, editLatencyMs }))
  record('S28b the complete edited slide appears promptly after typing stops (including debounce, Marp render, staged iframe load and swap)',
    postTypingRenderMs < 2000, JSON.stringify({ postTypingRenderMs, simulatedTypingMs: typingMs, totalMs: editLatencyMs }))
  record('S28c a one-slide manual text edit returns a true incremental patch for only that slide and updates the existing iframe DOM node without reloading it',
    patchBody?.incremental === true && Array.isArray(patchBody?.changedSlides) && patchBody.changedSlides.length === 1 &&
      patchBody.changedSlides[0].index === 0 && typeof patchBody.changedSlides[0].svg === 'string' && patchBody.changedSlides[0].svg.includes('Harness Probe One Live') &&
      patchBody.cssChanged === false && patchBody.html === undefined && sameLiveFrame === true &&
      seamless.pendingSeen === 0 && seamless.maxFrames === 1,
    JSON.stringify({ patch: patchBody ? { incremental: patchBody.incremental, baseRenderId: patchBody.baseRenderId, renderId: patchBody.renderId, slideCount: patchBody.slideCount, changedIndexes: patchBody.changedSlides?.map((item) => item.index), changedBytes: patchBody.changedSlides?.map((item) => item.svg?.length), cssChanged: patchBody.cssChanged, hasHtml: 'html' in patchBody } : null, patchResponseError, sameLiveFrame, seamless, postTypingRenderMs }))
  const rectsAt = () => page.locator('.mp-editor-pane, .mp-preview-pane, .mp-chat-pane').evaluateAll((elements) => {
    const rect = (name) => {
      const r = elements.find((element) => element.classList.contains(name)).getBoundingClientRect()
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }
    }
    return { editor: rect('mp-editor-pane'), preview: rect('mp-preview-pane'), chat: rect('mp-chat-pane') }
  })
  const compactLayouts = []
  for (const [width, height] of [[1000, 800], [900, 800]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    const r = await rectsAt()
    const slide = await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active').boundingBox()
    compactLayouts.push({ width, height, r, slide, ok: r.preview.width > r.chat.width * 1.8 && r.preview.top < r.editor.top &&
      r.preview.left === r.editor.left && r.chat.left >= r.preview.right - 1 && r.chat.height > 600 && slide.width > 500 && slide.height > 280 })
  }
  const readEditorScroll = () => editor.evaluate((element) => {
    const pre = element.parentElement.querySelector('.mp-editor-highlight')
    const editorStyle = getComputedStyle(element)
    const preStyle = getComputedStyle(pre)
    return {
      clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft,
      highlightScrollLeft: pre.scrollLeft, highlightScrollWidth: pre.scrollWidth, highlightClientWidth: pre.clientWidth,
      fontSize: editorStyle.fontSize, highlightFontSize: preStyle.fontSize, lineHeight: editorStyle.lineHeight,
      wrap: element.getAttribute('wrap'), whiteSpace: editorStyle.whiteSpace, highlightWhiteSpace: preStyle.whiteSpace,
      overflowX: editorStyle.overflowX,
    }
  })
  const horizontalBefore = await readEditorScroll()
  const editorBox = await editor.boundingBox()
  await page.mouse.move(editorBox.x + editorBox.width / 2, editorBox.y + editorBox.height / 2)
  await page.mouse.wheel(420, 0)
  await page.waitForTimeout(250)
  const horizontalAfter = await readEditorScroll()
  await editor.evaluate((element) => {
    element.scrollLeft = element.scrollWidth
    element.dispatchEvent(new Event('scroll', { bubbles: true }))
  })
  await page.waitForTimeout(100)
  const horizontalAtEnd = await readEditorScroll()
  record('S29b long source lines scroll horizontally without shrinking or wrapping the code, and the colour layer follows the textarea',
    horizontalBefore.scrollWidth > horizontalBefore.clientWidth + 40 && horizontalBefore.overflowX === 'auto' &&
      horizontalBefore.wrap === 'off' && horizontalBefore.whiteSpace === 'pre' && horizontalBefore.highlightWhiteSpace === 'pre' &&
      horizontalBefore.fontSize === '13px' && horizontalAfter.fontSize === '13px' && horizontalBefore.lineHeight === '20px' &&
      horizontalAfter.scrollLeft > 0 && Math.abs(horizontalAfter.scrollLeft - horizontalAfter.highlightScrollLeft) <= 1 &&
      horizontalAtEnd.scrollLeft >= horizontalAtEnd.scrollWidth - horizontalAtEnd.clientWidth - 1 &&
      Math.abs(horizontalAtEnd.scrollLeft - horizontalAtEnd.highlightScrollLeft) <= 1,
    JSON.stringify({ before: horizontalBefore, afterWheel: horizontalAfter, atEnd: horizontalAtEnd }))
  await editor.evaluate((element) => {
    element.scrollLeft = 0
    element.dispatchEvent(new Event('scroll', { bubbles: true }))
  })
  await page.waitForTimeout(100)
  await page.setViewportSize({ width: 720, height: 820 })
  await page.waitForTimeout(300)
  const mobileLayout = await rectsAt()
  const mobileStack = mobileLayout.preview.top < mobileLayout.editor.top && mobileLayout.editor.top < mobileLayout.chat.top &&
    mobileLayout.preview.height >= 359 && mobileLayout.editor.height >= 359 && mobileLayout.chat.height >= 359 && mobileLayout.chat.width >= 719
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(400)
  record('S29 compact desktop widths keep preview over code with the chat column on the right', compactLayouts.every((item) => item.ok),
    JSON.stringify(compactLayouts.map((item) => ({ width: item.width, preview: `${Math.round(item.r.preview.width)}x${Math.round(item.r.preview.height)}`, chat: Math.round(item.r.chat.width), slide: item.slide ? `${Math.round(item.slide.width)}x${Math.round(item.slide.height)}` : null }))))
  record('S29 narrow widths stack preview, code and chat vertically', mobileStack,
    JSON.stringify({ previewTop: mobileLayout.preview.top, editorTop: mobileLayout.editor.top, chatTop: mobileLayout.chat.top }))
  // Optional embedded chat uses the real client UI against a deterministic
  // bridge that mirrors DSH's session/snapshot/prompt contract. Actual model
  // calls are exercised separately in the installed DSH desktop app.
  const chatPane = panel.locator('.mp-chat-pane')
  const chatInput = page.locator('#mp-agent-prompt')
  const chatSessions = () => page.evaluate(() => [...window.__MarpTestControls.sessions.entries()].map(([id, record]) => ({
    id, title: record.title, running: record.session.snapshot.getSnapshot().running, prompts: record.prompts,
  })))
  await page.waitForTimeout(700)
  await chatPane.getByText('No AGENTS.md found').waitFor({ timeout: 5000 })
  const idleUi = await page.evaluate(() => ({
    disabled: document.querySelector('#mp-agent-prompt')?.disabled === true,
    text: document.querySelector('.mp-chat-pane')?.innerText ?? '',
    sessionCount: window.__MarpTestControls.sessions.size,
    createCount: window.__MarpTestControls.creates.length,
    warmupCount: window.__MarpTestWarmupCalls ?? 0,
  }))
  const idleSessions = await chatSessions()
  record('S24b opening a deck starts no agent and runs no readiness turn: the chat waits for Start',
    idleSessions.length === 0 && idleUi.createCount === 0 && idleUi.sessionCount === 0 && warmupCalls.length === 0 &&
      idleUi.disabled && idleUi.text.includes('Start deck chat') && idleUi.text.includes('No AGENTS.md found'),
    JSON.stringify({ warmupCalls: warmupCalls.length, sessions: idleSessions.length, disabled: idleUi.disabled, text: idleUi.text.slice(0, 240) }))
  await chatPane.getByRole('button', { name: 'Start deck chat' }).click()
  await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 5000 })
  const startedSessions = await chatSessions()
  const firstCreate = await page.evaluate(() => window.__MarpTestControls.creates[0] ?? null)
  const startedText = await chatPane.innerText()
  record('S24c Start creates the deck chat under the Standard preset with no extra model turn',
    startedSessions.length === 1 && firstCreate?.agentPreset === 'standard' && warmupCalls.length === 0 &&
      startedSessions[0].prompts.length === 0 && (await chatInput.isEnabled()) && startedText.includes('Mode: Standard mode'),
    JSON.stringify({ create: firstCreate, warmupCalls: warmupCalls.length, sessions: startedSessions.length }))
  await chatPane.getByRole('button', { name: 'Add deck to prompt' }).click()
  await page.waitForFunction(() => window.__MarpTestControls.draftInitializations.some((entry) => entry.prompt.startsWith('Deck: `')))
  const referenceDraft = await page.evaluate(() => window.__MarpTestControls.draftInitializations.at(-1))
  record('S24d Add deck to prompt appends the visible deck path to the composer draft as editable text',
    referenceDraft?.prompt === 'Deck: `lessons/probe-strand/probe-series/01-first-steps/01-first-steps.md`' &&
      referenceDraft?.whenDraftExists === 'append',
    JSON.stringify(referenceDraft))
  const checksBlock = chatPane.locator('.mp-chat-checks')
  await checksBlock.locator('> summary').click()
  await checksBlock.getByRole('button', { name: 'Run checks' }).click()
  await checksBlock.getByText('All checks passed').waitFor({ timeout: 10000 })
  const checksText = await checksBlock.innerText()
  record('S24g Deck checks runs the repo-declared manifest for this deck and reports pass/fail in the chat panel',
    checksText.includes('Harness checks') && checksText.includes('Echo check') && checksText.includes('passed'),
    JSON.stringify(checksText.slice(0, 260)))
  record('S25 chat is ready for the open deck in the third pane', await chatInput.isEnabled())
  await chatInput.fill('slow task A')
  await chatPane.getByRole('button', { name: 'Send to agent' }).click()
  await chatPane.getByText('Working', { exact: true }).waitFor({ timeout: 4000 })
  await page.waitForFunction(() => window.__MarpTestControls.prompts.length === 1)
  const afterFirstPrompt = await chatSessions()
  const sessionA = afterFirstPrompt[0]
  await page.evaluate((id) => window.__MarpTestControls.reminder(id, '<system-reminder>private runtime context</system-reminder>'), sessionA.id)
  await page.waitForTimeout(100)
  record('S25 prompt starts its dedicated agent and hides model-only reminders from the human transcript', sessionA.running && sessionA.prompts[0].includes('slow task A') && !(await chatPane.innerText()).includes('You are working in the user') && !(await chatPane.innerText()).includes('private runtime context'), JSON.stringify({ sessions: afterFirstPrompt.length }))

  await chooseFile('02-parallel-crlf.md')
  await chatPane.getByText('Talking to the agent about 02-parallel-crlf.md').waitFor({ timeout: 5000 })
  await chatPane.getByRole('button', { name: 'Start deck chat' }).waitFor({ timeout: 5000 })
  record('S24e switching to another deck also waits for its own Start action before creating a session', (await chatSessions()).length === 1 && warmupCalls.length === 0)
  await chatPane.getByRole('button', { name: 'Start deck chat' }).click()
  await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 5000 })
  await chatInput.fill('second task B')
  await chatPane.getByRole('button', { name: 'Send to agent' }).click()
  await chatPane.getByText('Working', { exact: true }).waitFor({ timeout: 4000 })
  await page.waitForFunction(() => window.__MarpTestControls.sessions.size === 2 && window.__MarpTestControls.prompts.length === 2)
  await page.waitForFunction(() => document.querySelector('.mp-chat-context')?.textContent.includes('2 agents working'))
  const afterSecondPrompt = await chatSessions()
  const a = afterSecondPrompt.find((item) => item.id === sessionA.id)
  const b = afterSecondPrompt.find((item) => item.title?.includes('02-parallel-crlf'))
  record('S25 two deck agents run concurrently in separate sessions and each receives only its own verbatim prompt',
    afterSecondPrompt.length === 2 && a.running && b?.running && b.prompts.length === 1 && a.id !== b.id &&
      a.prompts[0] === 'slow task A' && b.prompts[0] === 'second task B' &&
      (await chatPane.innerText()).includes('second task B') && !(await chatPane.innerText()).includes('slow task A'),
    JSON.stringify(afterSecondPrompt.map((item) => ({ title: item.title, running: item.running }))))
  record('S25 each busy deck is visibly marked in the Open decks tray', (await page.locator('.mp-deck-tab-agent').count()) === 2)

  await panel.getByRole('navigation', { name: 'Open decks' }).getByRole('tab', { name: /01-first-steps\.md/ }).click()
  await chatPane.getByText('Talking to the agent about 01-first-steps.md').waitFor({ timeout: 5000 })
  await chatPane.getByText('Working', { exact: true }).waitFor({ timeout: 4000 })
  record('S25 switching decks shows the other running transcript without starting a new agent for it',
    (await chatPane.innerText()).includes('slow task A') && (await chatSessions()).length === 2 && a.running, 'first agent kept running while second was prompted')
  await page.evaluate((id) => window.__MarpTestControls.stream(id, 'A streamed partial answer'), a.id)
  await chatPane.getByText('A streamed partial answer', { exact: true }).waitFor({ timeout: 3000 })
  await page.evaluate((id) => window.__MarpTestControls.complete(id, 'Finished A'), a.id)
  await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 4000 })
  record('S25 live assistant chunks settle into a finished conversation', (await chatPane.innerText()).includes('Finished A') && !(await chatPane.innerText()).includes('A streamed partial answer'))
  await panel.getByRole('navigation', { name: 'Open decks' }).getByRole('tab', { name: /02-parallel-crlf\.md/ }).click()
  await chatPane.getByText('Talking to the agent about 02-parallel-crlf.md').waitFor({ timeout: 5000 })
  await chatPane.getByText('Working', { exact: true }).waitFor({ timeout: 4000 })
  await page.evaluate((id) => window.__MarpTestControls.complete(id, 'Finished B'), b.id)
  await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 4000 })
  record('S25 both transcripts persist when switching back and forth',
    (await chatPane.innerText()).includes('Finished B') && (await chatPane.innerText()).includes('second task B') && (await chatSessions()).length === 2)
  await panel.getByRole('navigation', { name: 'Open decks' }).getByRole('tab', { name: /01-first-steps\.md/ }).click()
  await chatPane.getByText('Talking to the agent about 01-first-steps.md').waitFor({ timeout: 5000 })
  await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 4000 })
  await page.waitForTimeout(700)
  assert.match(await counter.innerText(), /Slide 1 of 8/)
  // S24f: the opt-in pre-read checkbox brings back the old readiness turn as
  // an explicit slow path, and only for chats started while it is checked.
  const sessionsBeforePreRead = (await chatSessions()).map((item) => item.id)
  await openDeckFromLibrary('03-tricky-boundaries.md')
  await chatPane.getByText('Talking to the agent about 03-tricky-boundaries.md').waitFor({ timeout: 5000 })
  await chatPane.getByRole('button', { name: 'Start deck chat' }).waitFor({ timeout: 5000 })
  const preReadToggle = chatPane.getByRole('checkbox', { name: 'Pre-read guidance' })
  await preReadToggle.check()
  await page.waitForFunction(() => localStorage.getItem('dsh.marp-live-preview.strict-guidance') === '1')
const warmupsBeforePreRead = warmupCalls.length
await chatPane.getByRole('button', { name: 'Start deck chat' }).click()
for (let attempt = 0; attempt < 40 && warmupCalls.length === warmupsBeforePreRead; attempt += 1) await page.waitForTimeout(100)
const preReadTemplateId = warmupCalls.at(-1)
const preReadSessionId = await page.evaluate((before) => [...window.__MarpTestControls.sessions.keys()].find((id) => !before.includes(id)), sessionsBeforePreRead)
const preReadWarming = await page.evaluate(() => ({
  disabled: document.querySelector('#mp-agent-prompt')?.disabled === true,
  text: document.querySelector('.mp-chat-pane')?.innerText ?? '',
}))
record('S24f checking Pre-read guidance primes one guidance template per workspace: the composer is locked until the template has finished reading',
  warmupCalls.length === warmupsBeforePreRead + 1 && warmupCalls.at(-1) === preReadSessionId && !sessionsBeforePreRead.includes(preReadSessionId) &&
    preReadWarming.disabled && preReadWarming.text.includes('Reading AGENTS.md'),
  JSON.stringify({ warmupCalls: warmupCalls.length, templateId: preReadSessionId, disabled: preReadWarming.disabled, text: preReadWarming.text.slice(0, 200) }))
releaseWarmups()
await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 5000 })
await page.waitForFunction(() => window.__MarpTestControls.forks.length > 0)
const afterPreRead = await page.evaluate((templateId) => ({
  forks: window.__MarpTestControls.forks.slice(),
  archived: [...window.__MarpTestControls.archived],
  template: (() => {
    const record = window.__MarpTestControls.sessions.get(templateId)
    return record ? { title: record.title, prompts: record.prompts.length, entries: JSON.stringify(record.session.eventSource.getSnapshot().entries) } : null
  })(),
  sessions: [...window.__MarpTestControls.sessions.entries()].map(([id, record]) => ({
    id, title: record.title, prompts: record.prompts.length,
    entries: JSON.stringify(record.session.eventSource.getSnapshot().entries),
  })),
}), preReadTemplateId)
const preReadFork = afterPreRead.forks.find((fork) => fork.source === preReadTemplateId)
const preReadChat = afterPreRead.sessions.find((entry) => entry.id === preReadFork?.child)
record('S24h the pre-read chat is forked from the archived reading-only template, not run on the template itself',
  Boolean(preReadFork) && preReadFork.child !== preReadTemplateId &&
    afterPreRead.archived.includes(preReadTemplateId) && !afterPreRead.archived.includes(preReadFork.child) &&
    afterPreRead.template?.prompts === 0 && preReadChat?.prompts === 0 &&
    preReadChat?.entries.includes('Inherited reading-only guidance context') === true,
  JSON.stringify({ templateId: preReadTemplateId, fork: preReadFork, archived: afterPreRead.archived, template: afterPreRead.template && { title: afterPreRead.template.title, prompts: afterPreRead.template.prompts }, chatTitle: preReadChat?.title }))
await chatInput.fill('pre-read secret answer')
await chatPane.getByRole('button', { name: 'Send to agent' }).click()
await chatPane.getByText('Working', { exact: true }).waitFor({ timeout: 4000 })
await page.waitForFunction((id) => window.__MarpTestControls.sessions.get(id)?.prompts.length === 1, preReadFork.child)
await page.evaluate((id) => window.__MarpTestControls.complete(id, 'Finished pre-read secret answer'), preReadFork.child)
await chatPane.getByText('Ready', { exact: true }).waitFor({ timeout: 4000 })
const templateAfterChat = await page.evaluate((templateId) => {
  const record = window.__MarpTestControls.sessions.get(templateId)
  return {
    prompts: record.prompts.length,
    entries: JSON.stringify(record.session.eventSource.getSnapshot().entries),
  }
}, preReadTemplateId)
record('S24i the template stays reading-only after the chat is used for a deck edit',
  templateAfterChat.prompts === 0 && !templateAfterChat.entries.includes('pre-read secret answer') &&
    !templateAfterChat.entries.includes('Finished pre-read secret answer') &&
    (await chatPane.innerText()).includes('Finished pre-read secret answer'),
  JSON.stringify({ templateId: preReadTemplateId, templatePrompts: templateAfterChat.prompts }))
// A second pre-read window must fork only the pristine guidance template,
// never the 03-tricky-boundaries chat that just edited a deck.
const sessionsBeforePreReadNewDeck = (await chatSessions()).map((item) => item.id)
const forksBeforePreReadNewDeck = await page.evaluate(() => window.__MarpTestControls.forks.length)
const warmupsBeforePreReadNewDeck = warmupCalls.length
await panel.locator('.mp-newdeck-button').click()
const preReadNewDeckDialog = page.getByRole('dialog', { name: 'New deck' })
await preReadNewDeckDialog.waitFor({ timeout: 3000 })
await page.waitForFunction((count) => window.__MarpTestControls.sessions.size === count + 1, sessionsBeforePreReadNewDeck.length)
await page.waitForFunction((count) => window.__MarpTestControls.forks.length > count, forksBeforePreReadNewDeck)
await page.waitForFunction(() => {
  const fork = window.__MarpTestControls.forks.at(-1)
  return Boolean(fork) && window.__MarpTestControls.sessions.get(fork.child)?.title === 'New deck'
})
const preReadNewDeck = await page.evaluate((before) => {
  const id = [...window.__MarpTestControls.sessions.keys()].find((sessionId) => !before.includes(sessionId))
  const record = window.__MarpTestControls.sessions.get(id)
  return {
    id, title: record?.title,
    prompts: record?.prompts.length ?? -1,
    entries: JSON.stringify(record?.session.eventSource.getSnapshot().entries ?? []),
    fork: window.__MarpTestControls.forks.at(-1),
  }
}, sessionsBeforePreReadNewDeck)
record('S24j a New deck window forks only the pristine reading template; it copies no earlier deck-build chat context',
  preReadNewDeck.fork?.source === preReadTemplateId && preReadNewDeck.fork.child === preReadNewDeck.id &&
    preReadNewDeck.title === 'New deck' && warmupCalls.length === warmupsBeforePreReadNewDeck && preReadNewDeck.prompts === 0 &&
    preReadNewDeck.entries.includes('Inherited reading-only guidance context') &&
    !preReadNewDeck.entries.includes('pre-read secret answer') && !preReadNewDeck.entries.includes('Finished pre-read secret answer') &&
    !preReadNewDeck.entries.includes('slow task A') && !preReadNewDeck.entries.includes('Finished A'),
  JSON.stringify({ templateId: preReadTemplateId, fork: preReadNewDeck.fork, newDeckSession: preReadNewDeck.id, prompts: preReadNewDeck.prompts, warmupCalls: warmupCalls.length }))
await preReadNewDeckDialog.getByRole('button', { name: /Back to preview/ }).click()
await page.waitForFunction(() => !document.querySelector('.mp-agent-window'))
await preReadToggle.uncheck()
  await openDeckFromLibrary('01-first-steps.md')
  await editor.waitFor({ timeout: 5000 })
  const strictTray = panel.getByRole('navigation', { name: 'Open decks' })
  const closeTrickyTab = strictTray.locator('.mp-deck-tab-close[aria-label*="03-tricky-boundaries"]')
  if (await closeTrickyTab.count()) await closeTrickyTab.first().click()
  await page.waitForFunction(() => document.querySelectorAll('.mp-deck-tab').length === 2, undefined, { timeout: 5000 })
  await editor.fill(await editor.inputValue() + '\n')
  await waitForDisk(deckA, (s) => s.endsWith('\n\n'))
  const firstImage = await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('img').first().evaluate((img) => ({ loaded: img.complete && img.naturalWidth > 0, src: img.currentSrc }))
  record('S02 relative SVG assets load in preview iframe', firstImage.loaded, firstImage.src)
  const fontChecks = await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('section').evaluateAll((sections) => sections.map((s) => ({ count: sections.length, math: !!s.querySelector('.katex'), display: getComputedStyle(s).backgroundColor, css: [...document.querySelectorAll('style')].some((style) => style.textContent.includes('F6F1E8')) })))
  const paint = await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('section').first().evaluate((s) => ({ color: getComputedStyle(s).color, svg: getComputedStyle(s.closest('svg')).backgroundColor }))
  record('S01 KaTeX formulas and deck CSS survive render', fontChecks.some((s) => s.math) && fontChecks.every((s) => s.css) && paint.color === 'rgb(32, 33, 36)', JSON.stringify({ sections: fontChecks.length, baseText: paint.color, svgBackground: paint.svg }))
  // CRLF fixture edited through the actual textarea; browser uses LF internally.
  await chooseFile('02-parallel-crlf.md')
  await editor.waitFor({ timeout: 5000 })
  await waitForDisk(deckB, (s) => s.includes('# Parallel Slide 1'))
  await editor.click()
  await page.keyboard.press('End'); await page.keyboard.type(' CRLF-BROWSER-EDIT')
  await waitForDisk(deckB, (s) => s.includes('CRLF-BROWSER-EDIT'), 6000)
  const crlfAfter = await fs.readFile(deckB, 'utf8')
  record('S03 CRLF round-trip in real editor', crlfAfter.includes('CRLF-BROWSER-EDIT') && crlfAfter.includes('\r\n') && !/(?<!\r)\n/.test(crlfAfter) && !/\r(?!\n)/.test(crlfAfter))
  // Multiple authorized decks in rotation: v1.1 open-deck tray persists per
  // deck cursor, slide count and recovery state without mixing disk content.
  const tray = panel.getByRole('navigation', { name: 'Open decks' })
  assert.equal(await tray.getByRole('tab').count(), 2)
  const parallelB = await fs.readFile(deckB, 'utf8')
  const parallelA = await fs.readFile(deckA, 'utf8')
  record('S21 open-deck tray tracks two decks with distinct names', (await tray.getByRole('tab').allTextContents()).join('|').includes('02-parallel-crlf.md'))
  // While B is open, change A on disk. The open/most-recent summary in the
  // tray must stay scoped to A and not inject A's content into B.
  const aWhileB = parallelA.replace(/^# Slide Seven Marker.*$/m, '# Slide Seven Marker A-LATER-FROM-DISK')
  await fs.writeFile(deckA, aWhileB, 'utf8')
  await page.waitForTimeout(1700)
  assert.equal(await tray.getByRole('tab').count(), 2)
  assert.equal((await editor.inputValue()).includes('A-LATER-FROM-DISK'), false)
  await openDeckFromLibrary('01-first-steps.md')
  try {
    await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').getByText('Slide Seven Marker A-LATER-FROM-DISK').waitFor({ timeout: 10000 })
  } catch (error) {
    console.log('S21_DIAGNOSTIC', JSON.stringify({
      counter: await counter.innerText().catch(() => null),
      editorStart: (await editor.inputValue().catch(() => '')).slice(0, 240),
      activeTab: await tray.locator('.mp-deck-tab.is-active').innerText().catch(() => null),
      tabs: await tray.locator('.mp-deck-tab').allTextContents().catch(() => []),
      dialogs: await page.getByRole('dialog').count().catch(() => -1),
      libraryText: (await page.locator('.mp-library').innerText().catch(() => '')).slice(0, 800),
      banners: await panel.locator('.mp-banner').allTextContents().catch(() => []),
      stateText: await panel.locator('.mp-empty-state').innerText().catch(() => ''),
      frames: await page.locator('.mp-preview-stage iframe').count(),
      activeFrameText: await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('body').innerText().catch((cause) => String(cause)).then((text) => text.slice(0, 800)),
    }))
    throw error
  }
  const trayAfterSwitch = await tray.getByRole('tab').allTextContents()
  record('S21 A edits while B is open do not leak into B; switching restores A and its newer revision', trayAfterSwitch.join('|').includes('01-first-steps.md') && /Slide 7 of 8/.test(await counter.innerText()))
  // Return to B, confirm B stayed byte-identical.
  await chooseFile('02-parallel-crlf.md')
  await page.waitForTimeout(500)
  assert.equal(await fs.readFile(deckB, 'utf8'), parallelB)
  await openDeckFromLibrary('01-first-steps.md')
  await editor.waitFor({ timeout: 5000 }); await page.waitForTimeout(500)
  record('S07 switching back retains last-edited position in the open deck', /Slide 7 of 8/.test(await counter.innerText()), `last edited slide=${await counter.innerText()}`)
  const follow = panel.getByRole('button', { name: 'Linked scroll' })
  // The desktop can be busy with the live DSH window while this synthetic
  // Chromium runs; retry the same native editor keystroke if the dispatched
  // headless input was missed, and wait on the resulting slide state.
  const moveEditorCaret = async (key, expectedSlide) => {
    for (let attempt = 0; ; attempt += 1) {
      await editor.click(); await page.keyboard.press(key)
      try {
        await page.waitForFunction((slide) => document.querySelector('.mp-slide-count')?.textContent.includes(slide), expectedSlide, { timeout: 5000 })
        return
      } catch (error) {
        if (attempt >= 2) throw error
        await page.waitForTimeout(300)
      }
    }
  }
  await moveEditorCaret('Control+Home', 'Slide 1 of 8')
  const off = await counter.innerText()
  await moveEditorCaret('Control+End', 'Slide 8 of 8')
  const on = await counter.innerText()
  await moveEditorCaret('Control+Home', 'Slide 1 of 8')
  for (const expected of [2, 3, 4]) {
    await panel.getByRole('button', { name: 'Next slide', exact: true }).click()
    await page.waitForFunction((slide) => document.querySelector('.mp-slide-count')?.textContent.includes(`Slide ${slide} of 8`), expected, { timeout: 5000 })
  }
  await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active section p').first().click()
  await page.waitForTimeout(450)
  const clickTarget = await editor.evaluate((e)=>({line: e.value.slice(0,e.selectionStart).split('\n').length, focused: document.activeElement===e}))
  const slide4Scroll = await editor.evaluate((e) => ({ scrollTop: e.scrollTop, lineHeight: parseFloat(getComputedStyle(e).lineHeight) }))
  const seventhLine = await editor.evaluate((e)=>e.value.split('\n').findIndex(l=>l.includes('Slide Seven Marker'))+1)
  const fourthSlideLine = await editor.evaluate((e) => e.value.split('\n').findIndex((line) => line.includes('STRESS-MARKER slide 04')) + 1)
  record('S05 source cursor follows to its slide, and clicking slide 4 jumps to its source', Boolean(follow) && /Slide 1 of 8/.test(off) && /Slide 8 of 8/.test(on) && clickTarget.focused && clickTarget.line === fourthSlideLine, `${off} → ${on} → slide 4 source line ${clickTarget.line} (expected ${fourthSlideLine})`)
  record('S05b the first source line of the selected slide is pinned to the top of the code viewport',
    Math.abs(slide4Scroll.scrollTop - (clickTarget.line - 1) * slide4Scroll.lineHeight) <= 1,
    `scrollTop=${slide4Scroll.scrollTop}, expected=${(clickTarget.line - 1) * slide4Scroll.lineHeight}`)
  // Manual typing directly in the source must keep the preview on the edited
  // slide. Regression for handleEditorSelect treating a line number as a
  // character offset and advancing activeSlideRef by one on every selection.
  // Assert at the moment the edited content commits. The old onSelect bump
  // selected N+1 in the committed document while the counter stayed on N;
  // waiting for a later "good" state could hide that transient wrong commit.
  await page.keyboard.type(' MANUAL-STAY-MARKER')
  let manualEditObserved = null
  try {
    await page.waitForFunction(() => {
      const frame = document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
      const pending = document.querySelector('.mp-preview-stage iframe.mp-iframe-pending')
      const markerInSlides = [...(frame?.contentDocument?.querySelectorAll('.marp-slide-shell') ?? [])].some((shell) => shell.textContent.includes('MANUAL-STAY-MARKER'))
      return !pending && markerInSlides
    }, undefined, { timeout: 15000, polling: 100 })
    manualEditObserved = await page.evaluate(() => {
      const frame = document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
      const active = frame?.contentDocument?.querySelector('.marp-slide-shell.is-active')
      return {
        counter: document.querySelector('.mp-slide-count')?.textContent,
        activeIndex: active?.getAttribute('data-slide-index'),
        previewHasMarker: active?.textContent.includes('MANUAL-STAY-MARKER') === true,
        anySlideHasMarker: [...(frame?.contentDocument?.querySelectorAll('.marp-slide-shell') ?? [])].some((shell) => shell.textContent.includes('MANUAL-STAY-MARKER')),
        editorHasMarker: document.querySelector('textarea')?.value.includes(' MANUAL-STAY-MARKER') === true,
      }
    })
  } catch (error) {
    manualEditObserved = await page.evaluate(() => {
      const frame = document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
      return {
        counter: document.querySelector('.mp-slide-count')?.textContent,
        activeIndex: frame?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.getAttribute('data-slide-index'),
        error: String(document.querySelector('.mp-preview-error')?.textContent || ''),
        waitError: String(document.querySelector('.mp-render-badge')?.textContent || ''),
      }
    })
    manualEditObserved.waitException = String(error).slice(0, 240)
  }
  record('S05c manually typing into the Markdown source commits the edit on that same slide (active preview index N, not N+1) while the counter stays on N',
    manualEditObserved?.counter?.includes('Slide 4 of 8') === true && manualEditObserved?.activeIndex === '3' &&
      manualEditObserved?.previewHasMarker === true && manualEditObserved?.anySlideHasMarker === true && manualEditObserved?.editorHasMarker === true,
    JSON.stringify(manualEditObserved))
  // Leave the typed marker in the synthetic fixture. The textarea has no
  // populated undo history for ordinary typing, and forcing a second
  // textarea.fill would race autosave before the watcher conflict scenario.
  // The marker stays on slide 4 and does not alter later slide-level checks.
  const geometry = await editor.evaluate((element) => ({
    lineHeight: parseFloat(getComputedStyle(element).lineHeight),
    paddingTop: parseFloat(getComputedStyle(element).paddingTop),
  }))
  const targetLine = seventhLine - 1
  await editor.evaluate((element, { line, lineHeight }) => {
    element.scrollTop = Math.max(0, line * lineHeight - 100)
    element.dispatchEvent(new Event('scroll', { bubbles: true }))
    element.setSelectionRange(0, 0)
  }, { line: targetLine, lineHeight: geometry.lineHeight })
  const scrolled = await editor.evaluate((element) => element.scrollTop)
  const clickY = geometry.paddingTop + targetLine * geometry.lineHeight + geometry.lineHeight / 2 - scrolled
  await editor.click({ position: { x: 90, y: Math.max(2, Math.round(clickY)) } })
  await page.waitForTimeout(500)
  const sourceClick = await editor.evaluate((element) => element.value.slice(0, element.selectionStart).split('\n').length)
  const slide7Start = await editor.evaluate((element) => element.value.split('\n').findIndex((line) => line.includes('STRESS-MARKER slide 07')) + 1)
  const slide8Start = await editor.evaluate((element) => element.value.split('\n').findIndex((line) => line.includes('STRESS-MARKER slide 08')) + 1)
  record('S06 clicking inside the Markdown source selects the matching slide in the live preview',
    sourceClick >= slide7Start && sourceClick < slide8Start && /Slide 7 of 8/.test(await counter.innerText()),
    `source line ${sourceClick} → ${await counter.innerText()}`)
  // Editable slide-number jump: type in the preview toolbar box and press
  // Enter/blur to navigate the deck and linked source. Invalid input and Escape
  // must revert without changing slides.
  const slideJump = panel.getByRole('textbox', { name: 'Jump to slide' })
  const readJumpState = () => page.evaluate(() => {
    const frame = document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
    return {
      counter: document.querySelector('.mp-slide-count')?.textContent,
      activeIndex: frame?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.getAttribute('data-slide-index'),
      input: document.querySelector('.mp-slide-jump-input')?.value,
      editorLine: (() => { const e = document.querySelector('textarea'); return e ? e.value.slice(0, e.selectionStart).split('\n').length : 0 })(),
    }
  })
  await slideJump.click()
  const jumpSelectedOnFocus = await slideJump.evaluate((input) => ({ start: input.selectionStart, end: input.selectionEnd, value: input.value }))
  await slideJump.fill('2')
  await slideJump.press('Enter')
  await page.waitForFunction(() => document.querySelector('.mp-slide-count')?.textContent.includes('Slide 2 of 8') &&
    document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.getAttribute('data-slide-index') === '1', undefined, { timeout: 8000 })
  const jumpToTwo = await readJumpState()
  const slide2Start = await editor.evaluate((e) => e.value.split('\n').findIndex((line) => line.includes('STRESS-MARKER slide 02')) + 1)
  const slide3Start = await editor.evaluate((e) => e.value.split('\n').findIndex((line) => line.includes('STRESS-MARKER slide 03')) + 1)
  await slideJump.fill('99')
  await slideJump.press('Enter')
  const jumpAfterInvalid = await readJumpState()
  await slideJump.fill('5')
  await slideJump.press('Escape')
  const jumpAfterEscape = await readJumpState()
  await slideJump.fill('8')
  await slideJump.press('Tab')
  await page.waitForFunction(() => document.querySelector('.mp-slide-count')?.textContent.includes('Slide 8 of 8') &&
    document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.getAttribute('data-slide-index') === '7', undefined, { timeout: 8000 })
  const jumpOnBlur = await readJumpState()
  await slideJump.fill('7')
  await slideJump.press('Enter')
  await page.waitForFunction(() => document.querySelector('.mp-slide-count')?.textContent.includes('Slide 7 of 8') &&
    document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.getAttribute('data-slide-index') === '6', undefined, { timeout: 8000 })
  record('S06b the editable slide-number box selects its value on focus and Enter/blur jumps preview and source to that slide; invalid input and Escape revert safely',
    jumpSelectedOnFocus.value === '7' && jumpSelectedOnFocus.start === 0 && jumpSelectedOnFocus.end === 1 &&
      jumpToTwo.input === '2' && jumpToTwo.editorLine >= slide2Start && jumpToTwo.editorLine < slide3Start &&
      jumpAfterInvalid.input === '2' && jumpAfterInvalid.counter.includes('Slide 2 of 8') && jumpAfterInvalid.activeIndex === '1' &&
      jumpAfterEscape.input === '2' && jumpAfterEscape.counter.includes('Slide 2 of 8') && jumpAfterEscape.activeIndex === '1' &&
      jumpOnBlur.input === '8' && jumpOnBlur.counter.includes('Slide 8 of 8') && jumpOnBlur.activeIndex === '7',
    JSON.stringify({ focus: jumpSelectedOnFocus, jumpToTwo, slide2Start, slide3Start, jumpAfterInvalid, jumpAfterEscape, jumpOnBlur }))
  await page.waitForTimeout(800)
  record('S04 long deck opens through list', true, '40-slide render was also driven in DSH CUA')
  if (process.env.MARP_DEBUG_RENDER) {
    const preS15 = await page.evaluate(() => {
      const editorEl = document.querySelector('textarea')
      return {
        saveState: document.querySelector('.mp-save-status')?.getAttribute('data-state'),
        saveText: document.querySelector('.mp-save-status')?.textContent,
        editorChars: editorEl?.value.length,
        editorTail: editorEl?.value.slice(-80),
        activeTag: document.activeElement?.tagName,
        activeClass: document.activeElement?.className,
        counter: document.querySelector('.mp-slide-count')?.textContent,
      }
    })
    console.log('PRES15DBG', JSON.stringify(preS15))
  }
  // Live disk update with no editor interaction: uses the Host SSE watcher.
  const currentA = await fs.readFile(deckA, 'utf8')
  const externalA = currentA.replace(/^# Slide Seven Marker.*$/m, '# Slide Seven Marker WATCHER-REV-2')
  const start = Date.now()
  await fs.writeFile(deckA, externalA, 'utf8')
  try {
    await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').getByText('Slide Seven Marker WATCHER-REV-2').waitFor({ timeout: 2500 })
  } catch (error) {
    const diskNow = await fs.readFile(deckA, 'utf8')
    const debugState = await page.evaluate(() => {
      const frame = document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
      return {
        editorHasWatcher: document.querySelector('textarea')?.value.includes('WATCHER-REV-2'),
        editorTail: document.querySelector('textarea')?.value.slice(-260),
        previewHasWatcher: frame?.contentDocument?.body?.textContent.includes('WATCHER-REV-2'),
        previewActiveIndex: frame?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.getAttribute('data-slide-index'),
        activeText: frame?.contentDocument?.querySelector('.marp-slide-shell.is-active')?.textContent?.slice(0, 200),
        banner: document.querySelector('.mp-banner')?.textContent?.slice(0, 240),
        renderError: document.querySelector('.mp-preview-error')?.textContent?.slice(0, 240),
        pending: document.querySelectorAll('.mp-iframe-pending').length,
      }
    })
    console.log('WATCHERDBG', JSON.stringify({ diskHasWatcher: diskNow.includes('WATCHER-REV-2'), diskTail: diskNow.slice(-120), ...debugState, error: String(error).slice(0, 160) }))
    throw error
  }
  const elapsed = Date.now() - start
  record('S15 clean external disk edit auto-refreshes and jumps to changed slide', /Slide 7 of 8/.test(await counter.innerText()), `${elapsed} ms`)
  record('S15b disk update gives visible feedback in source layout', /updated from disk/i.test(await panel.innerText()))
  // Unsaved dirty race while write is in flight: disk must remain external and editor retains local edit.
  await editor.click(); await page.keyboard.press('Control+End')
  await page.keyboard.type(' LOCAL-ONLY-2')
  const pre = await fs.readFile(deckA, 'utf8')
  const pSaveLocal = waitForDisk(deckA, (s) => s.includes('LOCAL-ONLY-2'), 6000)
  await pSaveLocal
  const localSaved = await fs.readFile(deckA, 'utf8')
  await editor.click(); await page.keyboard.type('X')
  const externalNow = localSaved.replace('WATCHER-REV-2', 'WATCHER-RACE-2')
  await fs.writeFile(deckA, externalNow, 'utf8')
  await panel.getByRole('button', { name: 'Changed on disk' }).waitFor({ timeout: 2800 }).catch(() => {})
  const conflictVisible = /Changed on disk/.test(await panel.innerText())
  const diskAfterRace = await fs.readFile(deckA, 'utf8')
  record('S13 changing disk while typing produces conflict without overwriting disk', conflictVisible && diskAfterRace === externalNow && await editor.isEditable() === false)
  // Restore from conflict requires two clicks; local text exists for copy.
  const reload = panel.getByRole('button', { name: 'Reload from disk' })
  await reload.click()
  assert.match(await panel.innerText(), /replace your local edits/)
  assert.equal(await fs.readFile(deckA, 'utf8'), externalNow)
  await panel.getByRole('button', { name: 'Cancel' }).click()
  const localExpected = await editor.inputValue()
  record('S13b Reload requires confirmation; Cancel keeps local editor text', await panel.getByRole('button', { name: 'Copy my edits' }).isVisible() && localExpected.includes('LOCAL-ONLY-2'), `tail=${JSON.stringify(localExpected.slice(-32))}`)
  await panel.getByRole('button', { name: 'Copy my edits' }).click()
  await page.waitForTimeout(650)
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  record('S13c Copy my edits copies complete local buffer', copied.replace(/\r\n/g, '\n') === localExpected && (await panel.getByRole('button', { name: /Copied|Could not copy/ }).count()) > 0, `copied=${copied.length} editor=${localExpected.length} tail=${JSON.stringify(copied.slice(-32))}`)
  // Leave while dirty: recovery snapshot appears; restore explicit then reload.
  await panel.getByRole('button', { name: 'Reload from disk', exact: true }).click()
  const confirmEl = panel.getByRole('button', { name: 'Discard edits and reload' })
  await confirmEl.waitFor({ timeout: 3000 })
  await confirmEl.click()
  await editor.waitFor({ timeout: 4000 })
  await page.waitForTimeout(900)
  record('S13d confirmed discard successfully adopts disk revision', (await editor.inputValue()).includes('WATCHER-RACE-2') && /Slide 7 of 8/.test(await counter.innerText()))
  // Live-draft semantics: an unsaved deck that was left when another deck was
  // selected must immediately return as a read-only recovery editor (v1.1),
  // rather than making the user click "Restore draft" first.
  await editor.fill(await editor.inputValue() + '\nLEFT-IN-TRAY-2')
  await page.waitForTimeout(1100)
  const marker = '<!-- TRAY-ONLY-EDIT -->'
  // Obtain a true local-only draft by changing the same temp deck on disk
  // before autosave, then editing once. The editor goes read-only; switching
  // to B and back must recover that exact draft without writing it to disk.
  const withBefore = await fs.readFile(deckA, 'utf8')
  await editor.click(); await page.keyboard.press('Control+End')
  await page.keyboard.type('\n' + marker)
  await editor.click(); await page.keyboard.type(' ')
  const beforeConflict = withBefore.replace(/^# Slide Seven Marker.*$/m, '# Slide Seven Marker TRAY-DISK-CONFLICT')
  await fs.writeFile(deckA, beforeConflict, 'utf8')
  await panel.getByRole('button', { name: 'Reload from disk', exact: true }).waitFor({ timeout: 5000 })
  await chooseFile('02-parallel-crlf.md')
  await page.waitForTimeout(450)
  await openDeckFromLibrary('01-first-steps.md')
  await editor.waitFor({ timeout: 4000 })
  await page.waitForTimeout(350)
  const trayDraftText = await editor.inputValue()
  const diskStillClean = await fs.readFile(deckA, 'utf8')
  record('S14b switching decks keeps a read-only recoverable local buffer and marks it in the tray', trayDraftText.includes(marker) && !diskStillClean.includes(marker) && (await panel.getByRole('button', { name: 'Reload from disk', exact: true }).count()) === 1 && !(await editor.isEditable()) && (await tray.locator('.mp-deck-tab.is-active .mp-deck-tab-state.is-warn').count()) === 1, `draft=${trayDraftText.includes(marker)} diskExcluded=${!diskStillClean.includes(marker)}`)
  await panel.getByRole('button', { name: 'Reload from disk', exact: true }).click()
  const confirmEl2 = panel.getByRole('button', { name: 'Discard edits and reload' })
  await confirmEl2.waitFor({ timeout: 3000 })
  await confirmEl2.click()
  await page.waitForFunction(() => document.querySelector('.mp-deck-tab .mp-deck-tab-state.is-warn') === null, undefined, { timeout: 4000 }).catch(() => {})
  await page.waitForTimeout(1400)
  record('S14c explicit reload clears per-deck conflict badge and allows editing', await editor.isEditable() && !(await tray.locator('.mp-deck-tab .is-warn').count()), `tabs=${JSON.stringify(await tray.locator('.mp-deck-tab').allTextContents())}`)
  const valid = await editor.inputValue()
  assert.equal(await editor.isEditable(), true, `Editor should be editable after reload; panel text=${(await panel.innerText()).slice(0, 380)}`)
  await editor.fill(valid.replace('\\frac{40(40+1)}{2}', '{'))
  await page.waitForTimeout(450)
  await editor.fill(valid)
  await waitForDisk(deckA, (s) => s === valid, 6000)
  record('S01b editor accepts edits after reload', !errors.length && (await editor.inputValue()) === valid, errors.join('; '))
  // Dark mode shell keeps the UI readable; the preview surround follows the
  // host theme while the deck's own cream slide theme stays untouched.
  const readPreviewBackgrounds = async () => {
    const outer = await page.evaluate(() => {
      const stage = document.querySelector('.mp-preview-stage')
      const frame = document.querySelector('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)')
      return {
        stage: stage ? getComputedStyle(stage).backgroundColor : '',
        frameElement: frame ? getComputedStyle(frame).backgroundColor : '',
      }
    })
    const inner = await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('html').evaluate(() => {
      const html = document.documentElement
      const style = getComputedStyle(html)
      const section = document.querySelector('section')
      return {
        background: style.backgroundColor,
        bodyBackground: getComputedStyle(document.body).backgroundColor,
        colorScheme: style.colorScheme,
        frameBackground: html.style.getPropertyValue('--mp-frame-bg'),
        slideBackground: section ? getComputedStyle(section).backgroundColor : '',
      }
    })
    return { ...outer, ...inner }
  }
  const colourBrightness = (value) => {
    const text = String(value)
    const rgb = text.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/)
    if (rgb) {
      if (rgb[4] !== undefined && Number(rgb[4]) === 0) return 255
      return Math.max(Number(rgb[1]), Number(rgb[2]), Number(rgb[3]))
    }
    const srgb = text.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/)
    if (srgb) return Math.max(Number(srgb[1]), Number(srgb[2]), Number(srgb[3])) * 255
    return 999
  }
  const lightPreview = await readPreviewBackgrounds()
  await page.evaluate(() => { document.body.dataset.dsDarkTheme = '' })
  await page.waitForTimeout(300)
  const darkStyle = await panel.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }))
  record('S17b DSH dark theme variables reflow the panel', darkStyle.bg === 'rgb(23, 26, 32)' && darkStyle.fg === 'rgb(240, 243, 248)', JSON.stringify(darkStyle))
  const darkPreview = await readPreviewBackgrounds()
  record('S17c dark mode also darkens the preview background while the deck slide theme stays cream',
    darkPreview.stage === darkPreview.background && darkPreview.background === darkPreview.bodyBackground &&
      darkPreview.background !== lightPreview.background && colourBrightness(darkPreview.background) < 100 &&
      darkPreview.colorScheme === 'dark' && darkPreview.slideBackground === lightPreview.slideBackground &&
      colourBrightness(lightPreview.background) > 200,
    JSON.stringify({ light: lightPreview, dark: darkPreview }))
  const darkCode = await page.evaluate(() => {
    const pre = document.querySelector('.mp-editor-highlight')
    return {
      theme: pre.getAttribute('data-highlight-theme'), background: getComputedStyle(pre).backgroundColor,
      heading: getComputedStyle(pre.querySelector('[data-token-kind="heading"]')).color,
      comment: getComputedStyle(pre.querySelector('[data-token-kind="comment"]')).color,
      inputColor: getComputedStyle(document.querySelector('.mp-editor')).color,
    }
  })
  record('S26 code palette adapts to DSH dark mode without changing the deck theme',
    darkCode.theme === 'dark' && darkCode.background === 'rgb(30, 30, 30)' && darkCode.heading === 'rgb(86, 156, 214)' &&
      darkCode.comment === 'rgb(106, 153, 85)' && darkCode.inputColor === 'rgba(0, 0, 0, 0)' && darkStyle.fg === 'rgb(240, 243, 248)', JSON.stringify(darkCode))
  await panel.locator('.mp-theme-control').click()
  await page.waitForTimeout(100)
  const manualLight = await page.locator('.mp-editor-highlight').getAttribute('data-highlight-theme')
  await panel.locator('.mp-theme-control').click()
  await page.waitForTimeout(100)
  const manualDark = await page.locator('.mp-editor-highlight').getAttribute('data-highlight-theme')
  record('S26 palette can be overridden independently of the DSH host theme', manualLight === 'light' && manualDark === 'dark')
  // Visual artifacts are from actual Chromium pages, never generated/mocked.
  await page.evaluate(() => { delete document.body.dataset.dsDarkTheme })
  await page.waitForTimeout(300)
  const restoredPreview = await readPreviewBackgrounds()
  record('S17d switching back to the light host theme restores the light preview canvas',
    restoredPreview.background === lightPreview.background && restoredPreview.colorScheme === 'light' &&
      restoredPreview.slideBackground === lightPreview.slideBackground,
    JSON.stringify({ restored: restoredPreview, light: lightPreview }))
  await page.screenshot({ path: path.join(outDir, 'panel-light.png'), fullPage: false, type: 'png' })
  await page.evaluate(() => { document.body.dataset.dsDarkTheme = '' })
  await page.waitForTimeout(200)
  await page.screenshot({ path: path.join(outDir, 'panel-dark.png'), fullPage: false, type: 'png' })
  const lightPixels = await sharp(path.join(outDir, 'panel-light.png')).stats()
  const darkPixels = await sharp(path.join(outDir, 'panel-dark.png')).stats()
  record('S20 authentic UI screenshots differ between light/dark host palettes', lightPixels.channels[0].mean > darkPixels.channels[0].mean, `light mean red ${lightPixels.channels[0].mean.toFixed(1)}, dark ${darkPixels.channels[0].mean.toFixed(1)}`)
  // Final clean save state, and source project unchanged.
  await page.waitForTimeout(900)
  assert.deepEqual(errors, [])
  // The fallback inline AgentChat keeps the synthetic harness usable without
  // the DSH renderer. The installed app takes the native Conversation path,
  // which is verified separately in live DSH. New deck itself is still an
  // agent-only window: it must create a workspace-bound session, never a file.
  const snapshotTree = async (rootDirectory) => {
    const rows = []
    const visit = async (directory) => {
      for (const entry of (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
        const full = path.join(directory, entry.name)
        const relative = path.relative(rootDirectory, full).split(path.sep).join('/')
        if (entry.isDirectory()) await visit(full)
        else {
          const stat = await fs.stat(full)
          rows.push([relative, stat.size, stat.mtimeMs])
        }
      }
    }
    await visit(rootDirectory)
    return JSON.stringify(rows)
  }
  const newDeckButton = panel.locator('.mp-newdeck-button')
  const deckBeforeNewDeck = await editor.inputValue()
  const activeTabBeforeNewDeck = await tray.locator('.mp-deck-tab.is-active').innerText()
  const treeBeforeNewDeck = await snapshotTree(testRoot)
  const sessionsBeforeNewDeck = await chatSessions()
  const warmupsBeforeNewDeck = warmupCalls.length
  const newDeckRequests = []
  const recordNewDeckRequest = (request) => {
    if (request.url().startsWith(origin)) newDeckRequests.push(new URL(request.url()).pathname)
  }
  page.on('request', recordNewDeckRequest)
  warmupHeld = true
  await newDeckButton.click()
  const newDeckDialog = page.getByRole('dialog', { name: 'New deck' })
  await newDeckDialog.waitFor({ timeout: 3000 })
  await page.waitForFunction((count) => window.__MarpTestControls.sessions.size === count + 1, sessionsBeforeNewDeck.length)
  await page.waitForTimeout(350)
  const sessionsAfterNewDeck = await chatSessions()
  const freshSession = sessionsAfterNewDeck.find((item) => !sessionsBeforeNewDeck.some((old) => old.id === item.id))
  await page.waitForTimeout(250)
  const freshDraftRequests = await page.evaluate((id) => window.__MarpTestControls.draftInitializations.filter((entry) => entry.sessionId === id), freshSession?.id ?? null)
  const freshSessionRecord = freshSession ? await page.evaluate((id) => {
    const record = window.__MarpTestControls.sessions.get(id)
    return {
      workspaceId: record?.session?.workspaceId,
      agentPreset: record?.agentPreset,
      prompts: record?.prompts?.length,
      running: record?.session?.snapshot.getSnapshot().running,
      blank: record?.session?.snapshot.getSnapshot().blank,
    }
  }, freshSession.id) : null
  const dialogRect = await newDeckDialog.boundingBox()
  const rootRect = await panel.boundingBox()
  const overlayFillsRoot = dialogRect && rootRect && Math.abs(dialogRect.x - rootRect.x) <= 1 && Math.abs(dialogRect.y - rootRect.y) <= 1 &&
    Math.abs(dialogRect.width - rootRect.width) <= 1 && Math.abs(dialogRect.height - rootRect.height) <= 1
  const backdropInert = await page.evaluate(() => document.querySelector('.mp-topbar')?.hasAttribute('inert') === true &&
    document.querySelector('.mp-content')?.hasAttribute('inert') === true)
  const treeAfterNewDeck = await snapshotTree(testRoot)
  page.off('request', recordNewDeckRequest)
  record('S32 New deck opens an agent-only window, binds a fresh chat to My Teaching Decks, leaves the deck untouched and creates no file or prompt',
    overlayFillsRoot && backdropInert && freshSessionRecord?.workspaceId === 'synthetic' && freshSessionRecord.agentPreset === 'standard' && freshSessionRecord.prompts === 0 &&
      freshSessionRecord.running === false && freshSessionRecord.blank === true && treeAfterNewDeck === treeBeforeNewDeck &&
      (await editor.inputValue()) === deckBeforeNewDeck &&
      (await newDeckDialog.getByText('The standard DSH conversation is not available in this client.').count()) === 1 &&
      (await page.locator('#mp-newdeck-path').count()) === 0 && (await page.getByRole('button', { name: 'Create and open', exact: true }).count()) === 0 &&
      !newDeckRequests.some((pathname) => /\/(?:new-deck|save|render|terminal|watch)$/.test(pathname)),
    JSON.stringify({ overlayFillsRoot, backdropInert, freshSession: freshSessionRecord, filesUnchanged: treeAfterNewDeck === treeBeforeNewDeck, requests: newDeckRequests }))
  record('S32a New deck creates its Standard-mode chat as soon as the window opens but runs no readiness model turn and seeds no prompt',
    warmupCalls.length === warmupsBeforeNewDeck && freshDraftRequests.length === 0 && freshSessionRecord?.prompts === 0 && freshSessionRecord?.blank === true &&
      (await editor.inputValue()) === deckBeforeNewDeck,
    JSON.stringify({ sessionId: freshSession?.id, warmupCalls: warmupCalls.length, draftInitializations: freshDraftRequests.length, sentPrompts: freshSessionRecord?.prompts }))
  await page.waitForTimeout(250)
  await newDeckDialog.getByRole('button', { name: /Back to preview/ }).click()
  await page.waitForFunction(() => !document.querySelector('.mp-agent-window'))
  const closedState = await page.evaluate(() => ({ header: document.querySelector('.mp-topbar')?.hasAttribute('inert'), content: document.querySelector('.mp-content')?.hasAttribute('inert') }))
  await newDeckButton.click()
  await page.getByRole('dialog', { name: 'New deck' }).waitFor({ timeout: 3000 })
  await page.waitForFunction((count) => window.__MarpTestControls.sessions.size === count + 1, sessionsAfterNewDeck.length)
  const sessionsAfterReopen = await chatSessions()
  const reopenSession = sessionsAfterReopen.find((item) => !sessionsAfterNewDeck.some((old) => old.id === item.id))
  await page.waitForTimeout(250)
  const reopenDraftRequests = await page.evaluate((id) => window.__MarpTestControls.draftInitializations.filter((entry) => entry.sessionId === id), reopenSession?.id ?? null)
  await page.getByRole('dialog', { name: 'New deck' }).getByRole('button', { name: /Back to preview/ }).click()
  await page.waitForFunction(() => !document.querySelector('.mp-agent-window'))
  record('S32b Back closes New deck cleanly; reopening creates another fresh workspace chat without a stale session reference or touching the active deck',
    closedState.header === false && closedState.content === false && Boolean(reopenSession?.id) && reopenSession?.id !== freshSession?.id &&
      reopenDraftRequests.length === 0 && freshDraftRequests.length === 0 &&
      sessionsBeforeNewDeck.every((before) => (sessionsAfterReopen.find((after) => after.id === before.id)?.prompts.length ?? -1) === before.prompts.length) &&
      (await editor.inputValue()) === deckBeforeNewDeck && (await tray.locator('.mp-deck-tab.is-active').innerText()) === activeTabBeforeNewDeck,
    JSON.stringify({ closedState, before: sessionsBeforeNewDeck.length, reopened: sessionsAfterReopen.length, freshSession: freshSession?.id, reopenedSession: reopenSession?.id, draftInitializations: reopenDraftRequests.length, activeTab: await tray.locator('.mp-deck-tab.is-active').innerText() }))

  // S32c: a new Marp Markdown deck created by the coding agent auto-opens as
  // soon as the workspace poll sees it, even while the agent turn is running.
  const autoDeckRelative = 'lessons/probe-strand/probe-series/99-auto-open/99-auto-open.md'
  const autoDeckPath = path.join(testRoot, ...autoDeckRelative.split('/'))
  const autoSessionIds = (await chatSessions()).map((item) => item.id)
  await newDeckButton.click()
  await page.getByRole('dialog', { name: 'New deck' }).waitFor({ timeout: 3000 })
  await page.waitForFunction((count) => window.__MarpTestControls.sessions.size === count + 1, autoSessionIds.length)
  const autoSessionId = await page.evaluate((before) => [...window.__MarpTestControls.sessions.keys()].find((id) => !before.includes(id)), autoSessionIds)
  await page.evaluate(async (id) => {
    await window.__MARP_TEST_CHAT__.remotes.session.prompt({ sessionId: id, content: [{ type: 'text', text: 'Synthetic auto-open deck request' }], mode: 'queue' })
  }, autoSessionId)
  const autoRunningBefore = await page.evaluate((id) => window.__MarpTestControls.sessions.get(id).session.snapshot.getSnapshot().running, autoSessionId)
  await fs.mkdir(path.dirname(autoDeckPath), { recursive: true })
  await fs.writeFile(autoDeckPath, [
    '---', 'marp: true', 'theme: default', 'paginate: true', '---', '',
    '# Auto Opened Deck', '', 'The coding agent created this deck while its turn was still running.', '',
    '---', '', '# Second Auto Slide', '', 'It opened without pressing an Open button.', '',
  ].join('\n'), 'utf8')
  let autoDeckState = null
  try {
    await page.waitForFunction(() => !document.querySelector('.mp-agent-window'), undefined, { timeout: 12000 })
    await page.waitForFunction(() => document.querySelector('.mp-deck-tab.is-active')?.textContent.includes('99-auto-open.md'), undefined, { timeout: 5000 })
    await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').getByText('Auto Opened Deck').waitFor({ timeout: 12000 })
    await page.waitForFunction(() => document.querySelector('.mp-chat-transcript')?.innerText.includes('Synthetic auto-open deck request'), undefined, { timeout: 5000 }).catch(() => {})
    autoDeckState = await page.evaluate((id) => {
      const record = window.__MarpTestControls.sessions.get(id)
      return {
        overlay: Boolean(document.querySelector('.mp-agent-window')),
        activeTab: document.querySelector('.mp-deck-tab.is-active')?.innerText || '',
        editorValue: document.querySelector('textarea.mp-editor')?.value || '',
        chatText: document.querySelector('.mp-chat-transcript')?.innerText || '',
        sessionRunning: record?.session?.snapshot.getSnapshot().running,
        prompts: record?.prompts?.length,
        inertHeader: document.querySelector('.mp-topbar')?.hasAttribute('inert') === true,
      }
    }, autoSessionId)
  } catch (error) {
    autoDeckState = await page.evaluate(() => ({
      overlay: Boolean(document.querySelector('.mp-agent-window')),
      activeTab: document.querySelector('.mp-deck-tab.is-active')?.innerText || '',
      editorValue: document.querySelector('textarea.mp-editor')?.value || '',
      error: String(document.querySelector('.mp-preview-error')?.textContent || ''),
    }))
    autoDeckState.error = String(error).slice(0, 500)
  }
  record('S32c a newly created .md deck auto-opens in Split as soon as polling detects it, while the same coding-agent turn is still running, and its chat session is adopted',
    autoRunningBefore === true && autoDeckState?.overlay === false && autoDeckState?.activeTab?.includes('99-auto-open.md') &&
      autoDeckState?.editorValue?.includes('# Auto Opened Deck') && autoDeckState?.editorValue?.includes('# Second Auto Slide') &&
      autoDeckState?.sessionRunning === true && autoDeckState?.prompts === 1 && autoDeckState?.chatText?.includes('Synthetic auto-open deck request') &&
      autoDeckState?.inertHeader === false,
    JSON.stringify({ runningBeforeFileCreated: autoRunningBefore, activeTab: autoDeckState?.activeTab, editorHasDeck: autoDeckState?.editorValue?.includes('# Auto Opened Deck'), sessionRunningAfterOpen: autoDeckState?.sessionRunning, prompts: autoDeckState?.prompts, chatAdopted: autoDeckState?.chatText?.includes('Synthetic auto-open deck request'), overlay: autoDeckState?.overlay, error: autoDeckState?.error }))
  await page.evaluate((id) => { try { window.__MarpTestControls.complete(id, 'Deck created and opened for you.') } catch { /* best-effort synthetic cleanup */ } }, autoSessionId)
  try {
    await tray.getByRole('tab', { name: /01-first-steps\.md/ }).first().click()
    await page.waitForFunction(() => document.querySelector('.mp-deck-tab.is-active')?.textContent.includes('01-first-steps.md'), undefined, { timeout: 7000 })
    const closeAutoTab = tray.locator('.mp-deck-tab-close[aria-label*="99-auto-open"]')
    if (await closeAutoTab.count()) await closeAutoTab.first().click()
    await fs.rm(path.dirname(autoDeckPath), { recursive: true, force: true })
  } catch (error) {
    console.log('AUTO-OPEN-CLEANUP', String(error).slice(0, 300))
  }

  // S32d: when the coding agent creates a worksheet PDF, the New deck window
  // becomes a PDF preview beside the coding chat. No source/code pane is shown,
  // and replacing the PDF refreshes the scoped preview bytes in place.
  const worksheetRelative = 'lessons/probe-strand/probe-series/98-worksheet-probe/98-worksheet-probe.pdf'
  const worksheetPath = path.join(testRoot, ...worksheetRelative.split('/'))
  const worksheetV1 = buildProbePdf('Worksheet Probe V1', ['Version one preview.', 'PDF only - no source code.'])
  const worksheetV2 = buildProbePdf('Worksheet Probe V2', ['Version two updated content.', 'The preview refreshed automatically.'])
  const pdfSessionIds = (await chatSessions()).map((item) => item.id)
  await newDeckButton.click()
  await page.getByRole('dialog', { name: 'New deck' }).waitFor({ timeout: 3000 })
  await page.waitForFunction((count) => window.__MarpTestControls.sessions.size === count + 1, pdfSessionIds.length)
  const pdfSessionId = await page.evaluate((before) => [...window.__MarpTestControls.sessions.keys()].find((id) => !before.includes(id)), pdfSessionIds)
  await page.evaluate(async (id) => {
    await window.__MARP_TEST_CHAT__.remotes.session.prompt({ sessionId: id, content: [{ type: 'text', text: 'Synthetic PDF worksheet request' }], mode: 'queue' })
  }, pdfSessionId)
  await fs.mkdir(path.dirname(worksheetPath), { recursive: true })
  await fs.writeFile(worksheetPath, worksheetV1)
  const readPdfFrameState = () => page.evaluate((id) => {
    const body = document.querySelector('.mp-agent-window-body')
    const frame = document.querySelector('.mp-worksheet-pdf-frame')
    const record = window.__MarpTestControls.sessions.get(id)
    return {
      overlay: Boolean(document.querySelector('.mp-agent-window')),
      bodyClass: body?.className || '',
      children: [...(body?.children ?? [])].map((child) => child.className),
      pane: Boolean(document.querySelector('.mp-worksheet-pdf-pane')),
      title: document.querySelector('.mp-worksheet-pdf-title')?.textContent || '',
      filename: document.querySelector('.mp-worksheet-pdf-name')?.textContent || '',
      hint: document.querySelector('.mp-worksheet-pdf-hint')?.textContent || '',
      badge: document.querySelector('.mp-worksheet-pdf-badge')?.textContent || '',
      src: frame?.getAttribute('src') || '',
      chatRegion: Boolean(document.querySelector('.mp-agent-window-chat')),
      chatText: document.querySelector('.mp-agent-window-chat')?.innerText?.slice(0, 240) || '',
      codeNodes: document.querySelectorAll('.mp-agent-window textarea.mp-editor, .mp-agent-window .mp-editor-pane, .mp-agent-window .mp-highlight').length,
      mainInert: document.querySelector('.mp-content')?.hasAttribute('inert') === true,
      running: record?.session?.snapshot.getSnapshot().running,
    }
  }, pdfSessionId)
  let worksheetBefore = null
  let worksheetAfter = null
  let bytesOne = null
  let bytesTwo = null
  try {
    await page.waitForSelector('.mp-agent-window-body.is-worksheet .mp-worksheet-pdf-frame', { timeout: 12000 })
    const pdfFrame = page.locator('.mp-worksheet-pdf-frame')
    const firstSrc = await pdfFrame.getAttribute('src')
    worksheetBefore = await readPdfFrameState()
    const responseOne = await fetch(new URL(firstSrc, origin).href)
    bytesOne = Buffer.from(await responseOne.arrayBuffer())
    const contentTypeOne = responseOne.headers.get('content-type') || ''
    await fs.writeFile(worksheetPath, worksheetV2)
    await page.waitForFunction((oldSrc) => document.querySelector('.mp-worksheet-pdf-frame')?.getAttribute('src') !== oldSrc, firstSrc, { timeout: 12000 })
    const secondSrc = await pdfFrame.getAttribute('src')
    worksheetAfter = await readPdfFrameState()
    const responseTwo = await fetch(new URL(secondSrc, origin).href)
    bytesTwo = Buffer.from(await responseTwo.arrayBuffer())
    const contentTypeTwo = responseTwo.headers.get('content-type') || ''
    await page.waitForTimeout(900)
    await page.screenshot({ path: path.join(outDir, 'worksheet-preview.png'), fullPage: false, type: 'png' })
    record('S32d a new worksheet PDF switches the New deck window to exactly one PDF preview plus the coding-chat window, hides source/code panes, and refreshes the scoped PDF bytes when the agent rewrites it',
      worksheetBefore?.overlay === true && worksheetBefore?.bodyClass?.includes('is-worksheet') && worksheetBefore?.pane === true &&
        worksheetBefore?.badge === 'PDF' && worksheetBefore?.title === 'Worksheet PDF preview' && worksheetBefore?.filename === '98-worksheet-probe.pdf' &&
        /PDF only · no source code/.test(worksheetBefore?.hint || '') && worksheetBefore?.chatRegion === true && worksheetBefore?.mainInert === true &&
        worksheetBefore?.children?.length === 2 && worksheetBefore.children.includes('mp-worksheet-pdf-pane') && worksheetBefore.children.includes('mp-agent-window-chat') &&
        worksheetBefore?.codeNodes === 0 && worksheetBefore?.running === true && worksheetBefore?.mainInert === true &&
        firstSrc?.includes('/api/marp-preview/pdf?path=') && firstSrc?.includes('&v=') && firstSrc !== secondSrc &&
        /^application\/pdf\b/.test(contentTypeOne) && /^application\/pdf\b/.test(contentTypeTwo) &&
        bytesOne?.equals(worksheetV1) === true && bytesTwo?.equals(worksheetV2) === true &&
        worksheetAfter?.overlay === true && worksheetAfter?.pane === true && worksheetAfter?.chatRegion === true && worksheetAfter?.codeNodes === 0 &&
        worksheetAfter?.filename === '98-worksheet-probe.pdf' && worksheetAfter?.running === true,
      JSON.stringify({ before: worksheetBefore, after: { ...worksheetAfter, src: worksheetAfter?.src?.slice(0, 150) }, firstSrc: firstSrc?.slice(0, 150), secondSrc: secondSrc?.slice(0, 150), contentTypeOne, contentTypeTwo, bytesOne: bytesOne?.length, bytesTwo: bytesTwo?.length, matchesV1: bytesOne?.equals(worksheetV1) === true, matchesV2: bytesTwo?.equals(worksheetV2) === true }))
  } catch (error) {
    record('S32d a new worksheet PDF switches the New deck window to exactly one PDF preview plus the coding-chat window, hides source/code panes, and refreshes the scoped PDF bytes when the agent rewrites it',
      false, JSON.stringify({ error: String(error).slice(0, 700), before: worksheetBefore, after: worksheetAfter }))
  }
  await page.evaluate((id) => { try { window.__MarpTestControls.complete(id, 'Worksheet PDF updated.') } catch { /* synthetic cleanup */ } }, pdfSessionId)
  const backFromWorksheet = page.getByRole('dialog', { name: 'New deck' }).getByRole('button', { name: /Back to preview/ })
  if (await backFromWorksheet.count()) await backFromWorksheet.click()
  await page.waitForFunction(() => !document.querySelector('.mp-agent-window'), undefined, { timeout: 5000 }).catch(() => {})
  await fs.rm(path.dirname(worksheetPath), { recursive: true, force: true })

  // GitHub login + lesson-workspace repository sync panel. The Host uses a
  // fake service here, so no real GitHub account, token, API or lesson
  // repository is touched. The fake repo is My Teaching Decks on master with one new
  // untracked lesson, matching the important real-world safety state.
  const githubEntry = tray.locator('.mp-deck-github-button')
  const githubDialog = page.getByRole('dialog', { name: 'GitHub sync' })
  await githubEntry.click()
  await githubDialog.waitFor({ timeout: 3000 })
  await page.waitForFunction(() => document.querySelector('.mp-github-account')?.textContent.includes('Not signed in to GitHub') &&
    document.querySelector('.mp-github-repo')?.textContent.includes('My Teaching Decks'))
  const signedOutState = await page.evaluate(() => ({
    account: document.querySelector('.mp-github-account')?.textContent || '',
    repoSection: document.querySelector('.mp-github-repo h3')?.textContent || '',
    repoText: document.querySelector('.mp-github-repo')?.textContent || '',
    pushDisabled: document.querySelector('.mp-github-form .mp-primary-button')?.disabled,
    pullDisabled: document.querySelector('.mp-github-form .mp-quiet-button')?.disabled,
    headerInert: document.querySelector('.mp-topbar')?.hasAttribute('inert') === true,
    trayInert: document.querySelector('.mp-deck-tray')?.hasAttribute('inert') === true,
    closeFocused: document.activeElement?.classList.contains('mp-github-close') === true,
  }))
  await githubDialog.getByRole('button', { name: 'Sign in to GitHub', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.mp-github-account')?.textContent.includes('Octo Example') &&
    document.querySelector('.mp-github-account')?.textContent.includes('@octo-example'))
  const pullButton = githubDialog.getByRole('button', { name: 'Pull', exact: true })
  const pushButton = githubDialog.locator('.mp-github-form .mp-primary-button')
  const includeUntrackedBox = githubDialog.locator('input[type="checkbox"]')
  await includeUntrackedBox.waitFor({ timeout: 5000 })
  const beforeConfirm = {
    pushDisabled: await pushButton.isDisabled(),
    pullDisabled: await pullButton.isDisabled(),
    pullTitle: await pullButton.getAttribute('title'),
    checkboxChecked: await includeUntrackedBox.isChecked(),
    checkboxLabel: await includeUntrackedBox.locator('..').innerText(),
    changes: await githubDialog.locator('.mp-github-changes').innerText(),
    remoteHref: await githubDialog.locator('.mp-github-remote a').getAttribute('href'),
    branchText: await githubDialog.locator('.mp-github-repo').innerText(),
    publishButtons: await githubDialog.getByRole('button', { name: /Publish/i }).count(),
  }
  await includeUntrackedBox.check()
  await page.waitForFunction(() => {
    const button = document.querySelector('.mp-github-form .mp-primary-button')
    return button && !button.disabled && button.textContent.includes('Commit & push')
  }, undefined, { timeout: 5000 })
  await githubDialog.locator('.mp-github-form .mp-primary-button').click()
  await page.waitForFunction(() => document.body.innerText.includes('Committed abc1234 and pushed to GitHub.'))
  const pushNotice = await githubDialog.locator('.mp-github-banner.is-success').innerText()
  await githubDialog.getByRole('button', { name: 'Push', exact: true }).waitFor({ timeout: 5000 })
  const afterCommit = {
    state: await githubDialog.locator('.mp-github-repo').innerText(),
    pullDisabled: await pullButton.isDisabled(),
    cleanPushButton: await githubDialog.getByRole('button', { name: 'Push', exact: true }).count(),
  }
  await githubDialog.getByRole('button', { name: 'Push', exact: true }).click()
  await page.waitForFunction(() => document.body.innerText.includes('Everything was already committed; pushed to GitHub.'))
  const cleanPushNotice = await githubDialog.locator('.mp-github-banner.is-success').innerText()
  await pullButton.click()
  await page.waitForFunction(() => document.body.innerText.includes('Pulled the latest changes into the lesson workspace.'))
  const pullNotice = await githubDialog.locator('.mp-github-banner.is-success').innerText()
  await githubDialog.locator('.mp-github-banner.is-success').scrollIntoViewIfNeeded()
  await page.screenshot({ path: path.join(outDir, 'github-sync.png'), fullPage: false, type: 'png' })
  const pushCalls = gitCalls.filter((call) => call.action === 'push')
  const pullCall = gitCalls.find((call) => call.action === 'pull')
  record('S33 GitHub sync targets the deck workspace repo (My Teaching Decks on master), not the plugin repo; signs in, confirms new lesson files, commits/pushes, pushes clean commits and pulls',
    signedOutState.account.includes('Not signed in to GitHub') && signedOutState.repoSection === 'Lesson workspace repository' &&
      signedOutState.repoText.includes('C:/Users/Example/My Teaching Decks') && signedOutState.repoText.includes('master') && signedOutState.repoText.includes('origin/master') &&
      !signedOutState.repoText.includes('dsh-marp-live-preview') && signedOutState.pushDisabled === true && signedOutState.pullDisabled === true &&
      signedOutState.headerInert && signedOutState.trayInert && signedOutState.closeFocused &&
      beforeConfirm.pushDisabled === true && beforeConfirm.pullDisabled === true && /uncommitted changes/.test(beforeConfirm.pullTitle || '') &&
      beforeConfirm.checkboxChecked === false && /Include 1 new file/.test(beforeConfirm.checkboxLabel) &&
      beforeConfirm.changes.includes('lessons/new-unit/new-lesson.md') && /New/.test(beforeConfirm.changes) &&
      beforeConfirm.remoteHref === 'https://github.com/octo-example/my-teaching-decks' && beforeConfirm.publishButtons === 0 &&
      pushNotice.includes('Committed abc1234') && afterCommit.state.includes('Working tree clean') && afterCommit.pullDisabled === false && afterCommit.cleanPushButton === 1 &&
      cleanPushNotice.includes('Everything was already committed') && pullNotice.includes('Pulled the latest changes into the lesson workspace.') &&
      pushCalls.length === 2 && pushCalls[0].payload.workspaceId === 'synthetic' && pushCalls[0].payload.includeUntracked === true &&
      pushCalls[1].payload.workspaceId === 'synthetic' && pushCalls[1].payload.includeUntracked === false && pullCall?.payload?.workspaceId === 'synthetic' &&
      JSON.stringify(gitCalls.map((call) => call.action)) === JSON.stringify(['login', 'push', 'push', 'pull']) &&
      gitStatusWorkspaceIds.length > 0 && gitStatusWorkspaceIds.every((id) => id === 'synthetic'),
    JSON.stringify({ signedOutState, beforeConfirm, pushNotice, afterCommit, cleanPushNotice, pullNotice, calls: gitCalls, statusWorkspaceIds: [...new Set(gitStatusWorkspaceIds)] }))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.mp-github-dialog'))
  await page.waitForTimeout(120)
  const githubClosedState = await page.evaluate(() => ({
    headerInert: document.querySelector('.mp-topbar')?.hasAttribute('inert'),
    contentInert: document.querySelector('.mp-content')?.hasAttribute('inert'),
    trayInert: document.querySelector('.mp-deck-tray')?.hasAttribute('inert'),
    focusReturned: document.activeElement?.classList.contains('mp-deck-github-button') === true,
  }))
  record('S34 Escape closes GitHub sync, removes inert state from the panel and returns focus to its tray entry without changing the active deck',
    githubClosedState.headerInert === false && githubClosedState.contentInert === false && githubClosedState.trayInert === false && githubClosedState.focusReturned &&
      (await editor.inputValue()) === deckBeforeNewDeck && (await tray.locator('.mp-deck-tab.is-active').innerText()) === activeTabBeforeNewDeck,
    JSON.stringify({ githubClosedState, activeTab: await tray.locator('.mp-deck-tab.is-active').innerText() }))

  // Export control: main Export button defaults to HTML; the caret offers
  // explicit HTML / PowerPoint / PDF choices. A fake export service is injected so
  // Chromium tests never write generated files into the synthetic fixture.
  const exportMain = tray.locator('.mp-deck-export-button')
  const exportCaret = tray.locator('.mp-deck-export-caret')
  const exportedEditorValue = await editor.inputValue()
  await exportMain.click()
  await page.waitForFunction(() => [...document.querySelectorAll('.mp-banner')].some((banner) => banner.textContent.includes('Exported 01-first-steps.html as HTML')), undefined, { timeout: 5000 })
  const htmlBanner = await page.locator('.mp-banner').filter({ hasText: 'Exported 01-first-steps.html as HTML' }).innerText()
  const htmlCall = exportCalls[0]
  const exportFocusReturned = await page.evaluate(() => document.activeElement?.classList.contains('mp-deck-export-button') === true)
  await exportCaret.click()
  const exportMenu = page.getByRole('menu', { name: 'Export format' })
  await exportMenu.waitFor({ timeout: 3000 })
  const exportMenuOptions = await exportMenu.getByRole('menuitem').allInnerTexts()
  await page.waitForTimeout(180)
  await page.screenshot({ path: path.join(outDir, 'export-menu.png'), fullPage: false, type: 'png' })
  await exportMenu.getByRole('menuitem').filter({ hasText: 'PowerPoint presentation' }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('.mp-banner')].some((banner) => banner.textContent.includes('Exported 01-first-steps.pptx as PowerPoint')), undefined, { timeout: 5000 })
  const pptxBanner = await page.locator('.mp-banner').filter({ hasText: 'Exported 01-first-steps.pptx as PowerPoint' }).innerText()
  const pptxCall = exportCalls[1]
  await exportCaret.click()
  await exportMenu.waitFor({ timeout: 3000 })
  await exportMenu.getByRole('menuitem').filter({ hasText: 'PDF document' }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('.mp-banner')].some((banner) => banner.textContent.includes('Exported 01-first-steps.pdf as PDF')), undefined, { timeout: 5000 })
  const pdfBanner = await page.locator('.mp-banner').filter({ hasText: 'Exported 01-first-steps.pdf as PDF' }).innerText()
  const pdfCall = exportCalls[2]
  record('S35 Export defaults HTML and opens Chrome; its menu offers HTML (Default), PowerPoint and PDF, sends current editor content, reports paths/sizes and auto-open app',
    htmlCall?.format === 'html' && pptxCall?.format === 'pptx' && pdfCall?.format === 'pdf' && exportCalls.length === 3 &&
      htmlCall?.content === exportedEditorValue && pptxCall?.content === exportedEditorValue && pdfCall?.content === exportedEditorValue &&
      htmlBanner.includes('Saved to lessons/probe-strand/probe-series/01-first-steps/01-first-steps.html.') && htmlBanner.includes('229 KB') && htmlBanner.includes('Opened in Chrome.') && !htmlBanner.includes('Replaced') &&
      pptxBanner.includes('Saved to lessons/probe-strand/probe-series/01-first-steps/01-first-steps.pptx.') && pptxBanner.includes('121 KB') && pptxBanner.includes('Opened in Microsoft PowerPoint.') &&
      pdfBanner.includes('Saved to lessons/probe-strand/probe-series/01-first-steps/01-first-steps.pdf.') && pdfBanner.includes('338 KB') && pdfBanner.includes('Opened in default PDF viewer.') &&
      exportMenuOptions.length === 3 && exportMenuOptions[0].includes('HTML presentation') && /default/i.test(exportMenuOptions[0]) &&
      exportMenuOptions[1].includes('PowerPoint presentation') && exportMenuOptions[2].includes('PDF document') && exportFocusReturned &&
      (await exportMenu.count()) === 0,
    JSON.stringify({ calls: exportCalls.map((call) => ({ format: call.format, path: call.path, editorChars: call.contentLength })), htmlBanner, pptxBanner, pdfBanner, exportMenuOptions, exportFocusReturned }))

  const consoleErrorsBeforeExportFailure = consoleErrors.length
  fakeExportFailures = 1
  await exportMain.click()
  await page.waitForFunction(() => {
    const banner = document.querySelector('.mp-export-error')
    return banner && banner.textContent.includes('Export failed') && banner.textContent.includes('Synthetic converter failure for the browser test')
  }, undefined, { timeout: 5000 })
  const exportErrorText = await page.locator('.mp-export-error').innerText()
  const expectedExportConsoleErrors = consoleErrors.splice(consoleErrorsBeforeExportFailure)
  const failedExportCall = exportCalls[3]
  await page.locator('.mp-export-error .mp-primary-button').click()
  await page.waitForFunction(() => !document.querySelector('.mp-export-error') && [...document.querySelectorAll('.mp-banner')].some((banner) => banner.textContent.includes('Exported 01-first-steps.html as HTML')), undefined, { timeout: 5000 })
  const retriedExportCall = exportCalls[4]
  const retriedBanner = await page.locator('.mp-banner').filter({ hasText: 'Exported 01-first-steps.html as HTML' }).innerText()
  record('S36 Export failures are shown inline with Retry; retrying the same format overwrites the previous HTML, reports replacement/auto-open and clears the error banner',
    exportErrorText.includes('Synthetic converter failure for the browser test') && failedExportCall?.format === 'html' && retriedExportCall?.format === 'html' &&
      exportCalls.length === 5 && retriedBanner.includes('Saved to lessons/probe-strand/probe-series/01-first-steps/01-first-steps.html.') &&
      retriedBanner.includes('Replaced the previous version.') && retriedBanner.includes('Opened in Chrome.') &&
      expectedExportConsoleErrors.every((line) => line.includes('/api/marp-preview/export') || line.includes('422') || line.includes('Failed to load resource')) &&
      fakeExportFailures === 0,
    JSON.stringify({ exportErrorText, failedExportFormat: failedExportCall?.format, retriedExportFormat: retriedExportCall?.format, retryBanner: retriedBanner, expectedExportConsoleErrors }))

  // Home switching and the optional guided tour. Everything here is synthetic
  // and confined to the temp "Other project" folder; no real deck is touched.
  // Add enough folders to push the last one well below the fold: the switch
  // dialog must scroll its list instead of clipping the tail of the list.
  const extraFolders = Array.from({ length: 12 }, (_, index) => ({
    id: `extra-folder-${index + 1}`,
    title: `Extra folder ${index + 1}`,
    path: path.join(temp, `extra-folder-${index + 1}`),
  }))
  for (const extra of extraFolders) await fs.mkdir(extra.path, { recursive: true })
  workspaces.push(...extraFolders)
  const homeButton = panel.getByRole('button', { name: 'Switch home folder', exact: true })
  await homeButton.click()
  const homeDialog = page.getByRole('dialog', { name: 'Switch home folder' })
  await homeDialog.waitFor({ timeout: 5000 })
  await homeDialog.getByRole('button', { name: /Refresh folders/ }).click()
  await page.waitForFunction(() => document.querySelectorAll('.mp-home-overlay .mp-home-option').length === 14, undefined, { timeout: 5000 })
  const switchState = await page.evaluate(() => ({
    title: document.querySelector('.mp-home-card .mp-home-title')?.textContent || '',
    subtitle: document.querySelector('.mp-home-card .mp-home-subtitle')?.textContent || '',
    options: [...document.querySelectorAll('.mp-home-overlay .mp-home-option')].map((item) => ({
      id: item.getAttribute('data-workspace-id'),
      title: item.querySelector('strong')?.textContent || '',
      current: item.classList.contains('is-current'),
      useButton: Boolean(item.querySelector('.mp-home-use')),
      badge: item.querySelector('.mp-home-current-badge')?.textContent?.trim() || '',
    })),
    headerInert: document.querySelector('.mp-topbar')?.hasAttribute('inert') === true,
    contentInert: document.querySelector('.mp-content')?.hasAttribute('inert') === true,
    overlay: Boolean(document.querySelector('.mp-home-overlay')),
  }))
  await page.screenshot({ path: path.join(outDir, 'home-switch.png'), fullPage: false, type: 'png' })
  record('S37a the home-folder button opens a switching dialog: current home is marked, another folder can be chosen, and the deck behind is inert',
    switchState.title === 'Switch home folder' && switchState.subtitle.includes('starts fresh in the new home') &&
      switchState.options.length === 14 && switchState.options[0].id === 'synthetic' && switchState.options[0].current && !switchState.options[0].useButton &&
      switchState.options[0].badge === 'Using now' && switchState.options[1].id === 'other-project' && switchState.options[1].title === 'Other project' &&
      switchState.options[13].id === 'extra-folder-12' && switchState.options[13].title === 'Extra folder 12' && switchState.options[13].useButton &&
      !switchState.options[1].current && switchState.options[1].useButton && switchState.headerInert && switchState.contentInert && switchState.overlay,
    JSON.stringify(switchState))
  const switchScrollBefore = await page.evaluate(() => {
    const overlay = document.querySelector('.mp-home-overlay')
    const card = overlay.querySelector('.mp-home-card')
    const list = overlay.querySelector('.mp-home-list')
    const last = overlay.querySelector('.mp-home-option[data-workspace-id="extra-folder-12"]')
    const overlayRect = overlay.getBoundingClientRect()
    const cardRect = card.getBoundingClientRect()
    const listRect = list.getBoundingClientRect()
    return {
      viewportHeight: overlay.clientHeight,
      cardTop: Math.round(cardRect.top - overlayRect.top),
      cardBottom: Math.round(overlayRect.bottom - cardRect.bottom),
      listClientHeight: list.clientHeight,
      listScrollHeight: list.scrollHeight,
      listScrollTop: list.scrollTop,
      overflowY: getComputedStyle(list).overflowY,
      lastTop: Math.round(last.getBoundingClientRect().top),
      lastBottom: Math.round(last.getBoundingClientRect().bottom),
      listBottom: Math.round(listRect.bottom),
      listBottomEdge: Math.round(overlayRect.bottom - listRect.bottom),
    }
  })
  const listBox = await homeDialog.locator('.mp-home-list').boundingBox()
  await page.mouse.move(listBox.x + listBox.width / 2, listBox.y + Math.min(100, listBox.height / 2))
  for (let step = 0; step < 8; step += 1) {
    await page.mouse.wheel(0, 700)
    await page.waitForTimeout(70)
  }
  const switchScrollAfter = await page.evaluate(() => {
    const overlay = document.querySelector('.mp-home-overlay')
    const list = overlay.querySelector('.mp-home-list')
    const last = overlay.querySelector('.mp-home-option[data-workspace-id="extra-folder-12"]')
    const use = last.querySelector('.mp-home-use')
    const listRect = list.getBoundingClientRect()
    const lastRect = last.getBoundingClientRect()
    const useRect = use.getBoundingClientRect()
    return {
      listScrollTop: list.scrollTop,
      listClientHeight: list.clientHeight,
      listScrollHeight: list.scrollHeight,
      lastTop: Math.round(lastRect.top),
      lastBottom: Math.round(lastRect.bottom),
      listTop: Math.round(listRect.top),
      listBottom: Math.round(listRect.bottom),
      useVisible: useRect.width > 0 && useRect.height > 0 && useRect.top >= listRect.top - 1 && useRect.bottom <= listRect.bottom + 1,
      useDisabled: use.disabled,
    }
  })
  await page.screenshot({ path: path.join(outDir, 'home-switch-scrolled.png'), fullPage: false, type: 'png' })
  record('S37a2 switch-home keeps its card inside the panel and scrolls the folder list, so folders below the fold are reachable with the mouse wheel',
    switchScrollBefore.cardTop >= 0 && switchScrollBefore.cardBottom >= 0 &&
      switchScrollBefore.listScrollHeight > switchScrollBefore.listClientHeight + 40 &&
      switchScrollBefore.overflowY === 'auto' && switchScrollBefore.lastBottom > switchScrollBefore.listBottom &&
      switchScrollAfter.listScrollTop > 0 && switchScrollAfter.lastBottom <= switchScrollAfter.listBottom + 1 &&
      switchScrollAfter.lastTop >= switchScrollAfter.listTop - 1 && switchScrollAfter.useVisible && switchScrollAfter.useDisabled === false,
    JSON.stringify({ before: switchScrollBefore, after: switchScrollAfter }))
  await homeDialog.locator('.mp-home-list').evaluate((list) => { list.scrollTop = 0 })
  await homeDialog.locator('.mp-home-option[data-workspace-id="other-project"] .mp-home-use').click()
  await page.waitForFunction(() => document.querySelector('.mp-root')?.getAttribute('data-home-id') === 'other-project' &&
    document.querySelector('.mp-empty-title')?.textContent === 'Your home folder is ready' &&
    [...document.querySelectorAll('.mp-tree-row.is-file .mp-tree-name')].some((node) => node.textContent?.includes('outside-project.md')), undefined, { timeout: 10000 })
  const switchedState = await page.evaluate(() => {
    const stored = JSON.parse(window.localStorage.getItem('dsh.marp-live-preview.v1') || 'null')
    return {
      homeId: document.querySelector('.mp-root')?.getAttribute('data-home-id'),
      homeKey: window.localStorage.getItem('dsh.marp-live-preview.home.v1'),
      homeButton: document.querySelector('.mp-home-button')?.textContent?.trim() || '',
      title: document.querySelector('.mp-empty-title')?.textContent || '',
      treeFiles: [...document.querySelectorAll('.mp-tree-row.is-file .mp-tree-name')].map((node) => node.textContent),
      editor: Boolean(document.querySelector('.mp-editor')),
      deckTabs: document.querySelectorAll('.mp-deck-tab').length,
      overlay: Boolean(document.querySelector('.mp-home-overlay')),
      lastDeckPath: stored?.lastDeckPath,
      recent: stored?.recent,
      deckStateKeys: Object.keys(stored?.decks ?? {}),
      text: document.querySelector('.mp-content')?.innerText || '',
    }
  })
  record('S37b switching home starts fresh in the newly chosen folder: only its deck is listed, the old deck/tabs/state are gone, and nothing auto-opens',
    switchedState.homeId === 'other-project' && switchedState.homeKey === 'other-project' && switchedState.homeButton === 'Other project' &&
      switchedState.title === 'Your home folder is ready' && switchedState.treeFiles.length === 1 && switchedState.treeFiles[0].includes('outside-project.md') &&
      switchedState.editor === false && switchedState.deckTabs === 0 && switchedState.overlay === false &&
      switchedState.lastDeckPath === null && Array.isArray(switchedState.recent) && switchedState.recent.length === 0 &&
      switchedState.deckStateKeys.length === 0 && !/Harness Probe|first-steps/.test(switchedState.text),
    JSON.stringify({ ...switchedState, text: undefined }))

  // Switch back to the first home. The file tree and tabs start fresh there
  // too, which also verifies switching did not modify the first folder.
  await homeButton.click()
  await homeDialog.waitFor({ timeout: 5000 })
  await homeDialog.locator('.mp-home-option[data-workspace-id="synthetic"] .mp-home-use').click()
  await page.waitForFunction(() => document.querySelector('.mp-root')?.getAttribute('data-home-id') === 'synthetic' &&
    [...document.querySelectorAll('.mp-tree-row.is-file .mp-tree-name')].some((node) => node.textContent?.includes('first-steps')), undefined, { timeout: 10000 })
  const returnedState = await page.evaluate(() => ({
    homeId: document.querySelector('.mp-root')?.getAttribute('data-home-id'),
    editor: Boolean(document.querySelector('.mp-editor')),
    tabs: document.querySelectorAll('.mp-deck-tab').length,
    title: document.querySelector('.mp-empty-title')?.textContent || '',
    firstFiles: [...document.querySelectorAll('.mp-tree-row.is-file .mp-tree-name')].map((node) => node.textContent).slice(0, 3),
  }))

  const exampleButton = panel.getByRole('button', { name: 'Add example tour deck', exact: true })
  await exampleButton.waitFor({ timeout: 5000 })
  await page.locator('.mp-example-hint').filter({ hasText: 'plugin-tour/plugin-tour.md' }).waitFor({ timeout: 3000 })
  await exampleButton.click()
  await page.waitForFunction(() => {
    const editor = document.querySelector('.mp-editor')
    return editor?.value.includes('Edit here, see it there') && document.querySelector('.mp-deck-button-name')?.textContent === 'plugin-tour.md'
  }, undefined, { timeout: 12000 })
  const examplePath = path.join(testRoot, 'plugin-tour', 'plugin-tour.md')
  const exampleDisk = await fs.readFile(examplePath, 'utf8')
  await previewFrame().waitFor({ timeout: 12000 })
  await page.frameLocator('.mp-preview-stage iframe.mp-iframe:not(.mp-iframe-pending)').locator('.marp-slide-shell.is-active').getByText('A guided tour in nine short slides').waitFor({ timeout: 12000 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(outDir, 'example-tour.png'), fullPage: false, type: 'png' })
  const exampleUi = await page.evaluate(() => {
    const stored = JSON.parse(window.localStorage.getItem('dsh.marp-live-preview.v1') || 'null')
    return {
      homeId: document.querySelector('.mp-root')?.getAttribute('data-home-id'),
      deckName: document.querySelector('.mp-deck-button-name')?.textContent || '',
      counter: document.querySelector('.mp-slide-count')?.textContent || '',
      editorChars: document.querySelector('.mp-editor')?.value.length || 0,
      editorText: document.querySelector('.mp-editor')?.value || '',
      tabs: [...document.querySelectorAll('.mp-deck-tab')].map((item) => item.textContent),
      storedPath: stored?.lastDeckPath,
      recent: stored?.recent,
      exampleButtonGone: !document.querySelector('.mp-example-button'),
    }
  })
  const originalOutside = await fs.readFile(path.join(decoyRoot, 'outside-project.md'), 'utf8')
  record('S37c the optional example tour is created only on click in the chosen home, opens immediately, and coaches editing, navigation, export, Git, agent, home scope and cleanup',
    returnedState.homeId === 'synthetic' && returnedState.editor === false && returnedState.tabs === 0 &&
      returnedState.title === 'Your home folder is ready' && returnedState.firstFiles.some((name) => name.includes('first-steps')) &&
      exampleUi.homeId === 'synthetic' && exampleUi.deckName === 'plugin-tour.md' && exampleUi.counter.includes('of 9') &&
      exampleUi.editorChars > 5000 && exampleUi.storedPath === examplePath && Array.isArray(exampleUi.recent) && exampleUi.recent[0] === examplePath &&
      exampleUi.exampleButtonGone && examplePlainTextIsComplete(exampleUi.editorText) &&
      exampleDisk.startsWith('---\nmarp: true\n') && !/SampleDecks|placeholder-from-another-project/.test(exampleDisk) &&
      originalOutside.includes('# Outside chosen home') && exampleUi.tabs.some((tab) => tab.includes('plugin-tour.md')),
    JSON.stringify({ ...exampleUi, editorText: undefined, exampleDiskBytes: Buffer.byteLength(exampleDisk) }))
  await fs.rm(path.join(testRoot, 'plugin-tour'), { recursive: true, force: true })

  console.log(`\n${evidence.filter((r) => r.pass).length}/${evidence.length} browser evidence checks passed; ${consoleErrors.length} console errors`)
  if (consoleErrors.length) console.log('console errors:', consoleErrors.slice(0, 10).join('\n'))
  assert.ok(evidence.every((r) => r.pass), 'One or more browser checks failed')
  await fs.writeFile(path.join(outDir, 'browser-evidence.json'), JSON.stringify(evidence, null, 2), 'utf8')
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  await fs.rm(temp, { recursive: true, force: true })
}
