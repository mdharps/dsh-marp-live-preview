import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { createDeckService } from '../lib/deck-service.js'
import { createExportService, findExportBrowser, findChromeExecutable, findPowerPointExecutable, normalizeExportFormat, openExportedFile } from '../lib/export-service.js'
import { createMarpPreviewHandler } from '../lib/api.js'

async function makeExportFixture(t, deckName = 'export-demo') {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-export-'))
  const workspace = path.join(root, 'Demo Workspace')
  const lesson = path.join(workspace, 'lessons', 'demo-unit')
  await fs.mkdir(lesson, { recursive: true })
  await fs.writeFile(path.join(lesson, 'swatch.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#b5651d"/></svg>', 'utf8')
  const deckPath = path.join(lesson, `${deckName}.md`)
  const original = [
    '---', 'marp: true', 'math: katex', 'paginate: true', '---', '',
    '# Disk heading', '', 'A formula: $a^2 + b^2 = c^2$', '', '![swatch](swatch.svg)', '',
    '---', '', '# Disk second slide', '', 'Done.', '',
  ].join('\n')
  await fs.writeFile(deckPath, original, 'utf8')
  const workspaces = [{ id: 'demo', title: 'Demo Workspace', path: workspace }]
  const decks = createDeckService({ getWorkspaces: () => workspaces })
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  return { root, workspace, lesson, deckPath, original, decks, workspaces }
}

test('export format normalization defaults to HTML and accepts only HTML/PPTX/PDF aliases', () => {
  assert.equal(normalizeExportFormat(), 'html')
  assert.equal(normalizeExportFormat(undefined), 'html')
  assert.equal(normalizeExportFormat(''), 'html')
  assert.equal(normalizeExportFormat('HTML'), 'html')
  assert.equal(normalizeExportFormat('.htm'), 'html')
  assert.equal(normalizeExportFormat('pptx'), 'pptx')
  assert.equal(normalizeExportFormat('.PPTX'), 'pptx')
  assert.equal(normalizeExportFormat('powerpoint'), 'pptx')
  assert.equal(normalizeExportFormat('pdf'), 'pdf')
  assert.equal(normalizeExportFormat(' .PDF '), 'pdf')
  for (const invalid of ['png', 'docx', '../pptx', 'exe']) {
    assert.throws(() => normalizeExportFormat(invalid), (error) => error.code === 'invalid_export_format' && error.status === 400)
  }
  const explicit = findExportBrowser({ MARP_PREVIEW_BROWSER_PATH: process.execPath })
  assert.equal(explicit, process.execPath)
  assert.equal(findChromeExecutable({ MARP_PREVIEW_CHROME_PATH: process.execPath }), process.execPath)
  assert.equal(findPowerPointExecutable({ MARP_PREVIEW_POWERPOINT_PATH: process.execPath }), process.execPath)
})

test('HTML export defaults to HTML, uses current unsaved editor content and overwrites the same-named previous export while opening Chrome', async (t) => {
  const { lesson, deckPath, original, decks } = await makeExportFixture(t)
  const openedCalls = []
  const exports = createExportService({
    decks,
    nodeExecutable: process.execPath,
    openFile: async (filePath, format) => {
      openedCalls.push({ filePath, format })
      return { opened: true, opener: 'chrome', application: 'Chrome' }
    },
  })
  t.after(() => exports.dispose())
  const unsaved = original.replace('# Disk heading', '# Unsaved Export Heading').replace('# Disk second slide', '# Unsaved second slide')

  const first = await exports.exportDeck({ path: deckPath, content: unsaved })
  assert.equal(first.ok, true)
  assert.equal(first.export.format, 'html')
  assert.equal(first.export.fileName, 'export-demo.html')
  assert.equal(first.export.relativePath, 'lessons/demo-unit/export-demo.html')
  assert.equal(first.export.path, path.join(lesson, 'export-demo.html'))
  assert.equal(first.export.replaced, false)
  assert.equal(first.export.numbered, undefined)
  assert.equal(first.export.opened, true)
  assert.equal(first.export.opener, 'chrome')
  assert.equal(first.export.application, 'Chrome')
  assert.equal(first.export.openError, '')
  assert.ok(first.export.bytes > 10_000)
  assert.equal(first.export.bytes, (await fs.stat(first.export.path)).size)
  assert.equal(first.export.workspaceTitle, 'Demo Workspace')
  assert.equal(first.export.deckRelativePath, 'lessons/demo-unit/export-demo.md')
  assert.ok(first.export.durationMs >= 0)
  assert.deepEqual(openedCalls, [{ filePath: first.export.path, format: 'html' }])
  const html = await fs.readFile(first.export.path, 'utf8')
  assert.match(html, /^<!DOCTYPE html>/i)
  assert.match(html, /data-marpit-svg/)
  assert.match(html, /Unsaved Export Heading/)
  assert.doesNotMatch(html, /Disk heading/)
  assert.match(html, /katex/i)
  assert.match(html, /<img[^>]+src="swatch\.svg"/i)
  assert.equal(await fs.readFile(deckPath, 'utf8'), original, 'exporting unsaved content must not save over the Markdown source')
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['export-demo.html', 'export-demo.md', 'swatch.svg'], 'temporary hidden export inputs/outputs are cleaned up')

  const revised = original.replace('# Disk heading', '# Revised Export Heading')
  const second = await exports.exportDeck({ path: deckPath, format: 'html', content: revised })
  assert.equal(second.export.replaced, true, 'an existing same-named export is replaced rather than numbered')
  assert.equal(second.export.fileName, 'export-demo.html')
  assert.equal(second.export.relativePath, 'lessons/demo-unit/export-demo.html')
  assert.equal(second.export.path, first.export.path)
  assert.equal(second.export.opened, true)
  assert.equal(openedCalls.length, 2)
  assert.deepEqual(openedCalls[1], { filePath: second.export.path, format: 'html' })
  const revisedHtml = await fs.readFile(second.export.path, 'utf8')
  assert.match(revisedHtml, /Revised Export Heading/)
  assert.doesNotMatch(revisedHtml, /Unsaved Export Heading/)
  assert.equal(await fs.readFile(deckPath, 'utf8'), original)
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['export-demo.html', 'export-demo.md', 'swatch.svg'], 'overwriting leaves one same-named HTML export and no numbered duplicate')

  assert.match(await fs.readFile(second.export.path, 'utf8'), /Revised Export Heading/)
})

test('PPTX export uses Marp CLI and headless Chrome, replaces an existing same-named file and opens PowerPoint', { skip: findExportBrowser() ? false : 'No Chrome/Edge browser is installed for headless PPTX rendering' }, async (t) => {
  const { lesson, deckPath, original, decks } = await makeExportFixture(t)
  const openedCalls = []
  const exports = createExportService({
    decks,
    nodeExecutable: process.execPath,
    openFile: async (filePath, format) => {
      openedCalls.push({ filePath, format })
      return { opened: true, opener: 'powerpoint', application: 'Microsoft PowerPoint' }
    },
  })
  t.after(() => exports.dispose())
  const existingPath = path.join(lesson, 'export-demo.pptx')
  await fs.writeFile(existingPath, 'PREVIOUS-PPTX-EXPORT-REPLACE-ME', 'utf8')
  const content = original.replace('# Disk heading', '# PowerPoint Export Heading')
  const result = await exports.exportDeck({ path: deckPath, format: 'pptx', content })
  assert.equal(result.ok, true)
  assert.equal(result.export.format, 'pptx')
  assert.equal(result.export.fileName, 'export-demo.pptx')
  assert.equal(result.export.relativePath, 'lessons/demo-unit/export-demo.pptx')
  assert.equal(result.export.path, existingPath)
  assert.equal(result.export.replaced, true)
  assert.equal(result.export.numbered, undefined)
  assert.equal(result.export.opened, true)
  assert.equal(result.export.opener, 'powerpoint')
  assert.equal(result.export.application, 'Microsoft PowerPoint')
  assert.equal(result.export.openError, '')
  assert.deepEqual(openedCalls, [{ filePath: existingPath, format: 'pptx' }])
  assert.ok(result.export.bytes > 20_000)
  const archive = await fs.readFile(result.export.path)
  assert.equal(archive.subarray(0, 4).toString('latin1'), 'PK\u0003\u0004')
  assert.equal(archive.includes(Buffer.from('PREVIOUS-PPTX-EXPORT-REPLACE-ME', 'utf8')), false, 'the previous PPTX payload is gone after overwrite')
  const names = archive.toString('latin1')
  assert.ok(names.includes('[Content_Types].xml'))
  assert.ok(names.includes('ppt/presentation.xml'))
  assert.ok(names.includes('ppt/slides/slide1.xml'))
  assert.ok(names.includes('ppt/slides/slide2.xml'))
  assert.ok(names.includes('ppt/media/'))
  assert.equal(await fs.readFile(deckPath, 'utf8'), original)
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['export-demo.md', 'export-demo.pptx', 'swatch.svg'])
})

test('PDF export uses Marp CLI and headless Chrome, replaces an existing same-named file and opens the default PDF viewer', { skip: findExportBrowser() ? false : 'No Chrome/Edge browser is installed for headless PDF rendering' }, async (t) => {
  const { lesson, deckPath, original, decks } = await makeExportFixture(t, 'export-pdf')
  const openedCalls = []
  const exports = createExportService({
    decks,
    nodeExecutable: process.execPath,
    openFile: async (filePath, format) => {
      openedCalls.push({ filePath, format })
      return { opened: true, opener: 'file-association', application: 'default PDF viewer' }
    },
  })
  t.after(() => exports.dispose())
  const existingPath = path.join(lesson, 'export-pdf.pdf')
  await fs.writeFile(existingPath, 'OLD PDF EXPORT PLACEHOLDER', 'utf8')
  const content = original.replace('# Disk heading', '# PDF Export Heading')
  const result = await exports.exportDeck({ path: deckPath, format: 'pdf', content })
  assert.equal(result.ok, true)
  assert.equal(result.export.format, 'pdf')
  assert.equal(result.export.fileName, 'export-pdf.pdf')
  assert.equal(result.export.relativePath, 'lessons/demo-unit/export-pdf.pdf')
  assert.equal(result.export.path, existingPath)
  assert.equal(result.export.replaced, true)
  assert.equal(result.export.opened, true)
  assert.equal(result.export.opener, 'file-association')
  assert.equal(result.export.application, 'default PDF viewer')
  assert.deepEqual(openedCalls, [{ filePath: existingPath, format: 'pdf' }])
  const pdf = await fs.readFile(result.export.path)
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-')
  assert.ok(pdf.length > 10_000)
  assert.equal(pdf.includes(Buffer.from('OLD PDF EXPORT PLACEHOLDER')), false)
  assert.match(pdf.toString('latin1'), /%%EOF\s*$/)
  // Marp's PDFKit output compresses page dictionaries in object streams, so
  // validate the PDF envelope here; page count is checked with pdfinfo in the
  // manual stress run rather than relying on plaintext `/Type /Page` matches.
  assert.match(pdf.toString('latin1'), /\/Type\s*\/Catalog\b|\/ObjStm\b/)
  assert.equal(await fs.readFile(deckPath, 'utf8'), original)
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['export-pdf.md', 'export-pdf.pdf', 'swatch.svg'])
})

test('openExportedFile launches Chrome for HTML, Microsoft PowerPoint for PPTX and Windows file association for PDF', { skip: process.platform !== 'win32' ? 'Windows executable fallback is exercised only on Windows' : false }, async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-open-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const chrome = path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe')
  const powerPoint = path.join(root, 'Microsoft Office', 'root', 'Office16', 'POWERPNT.EXE')
  await fs.mkdir(path.dirname(chrome), { recursive: true })
  await fs.mkdir(path.dirname(powerPoint), { recursive: true })
  await fs.writeFile(chrome, 'fake chrome', 'utf8')
  await fs.writeFile(powerPoint, 'fake powerpoint', 'utf8')
  const env = {
    ProgramFiles: root,
    'ProgramFiles(x86)': path.join(root, 'x86'),
    LOCALAPPDATA: root,
    SystemRoot: process.env.SystemRoot || 'C:\\Windows',
    ELECTRON_RUN_AS_NODE: '1',
  }
  assert.equal(findChromeExecutable(env), chrome)
  assert.equal(findPowerPointExecutable(env), powerPoint)
  const launches = []
  const fakeSpawn = (command, args, options) => {
    const launch = { command, args, options }
    launches.push(launch)
    const child = new EventEmitter()
    child.unref = () => { launch.unref = true }
    Promise.resolve().then(() => child.emit('spawn'))
    return child
  }
  const htmlPath = path.join(root, 'Lesson One.html')
  const pptxPath = path.join(root, 'Lesson One.pptx')
  const pdfPath = path.join(root, 'Lesson One.pdf')
  const html = await openExportedFile(htmlPath, 'html', { platform: 'win32', env, spawnImpl: fakeSpawn })
  assert.deepEqual(html, { opened: true, opener: 'chrome', application: 'Chrome' })
  assert.equal(launches[0].command, chrome)
  assert.deepEqual(launches[0].args, [htmlPath])
  assert.equal(launches[0].options.detached, true)
  assert.equal(launches[0].options.stdio, 'ignore')
  assert.equal(launches[0].unref, true)
  assert.equal('ELECTRON_RUN_AS_NODE' in launches[0].options.env, false, 'GUI viewers must never inherit Electron-as-Node mode')
  const pptx = await openExportedFile(pptxPath, 'pptx', { platform: 'win32', env, spawnImpl: fakeSpawn })
  assert.deepEqual(pptx, { opened: true, opener: 'powerpoint', application: 'Microsoft PowerPoint' })
  assert.equal(launches[1].command, powerPoint)
  assert.deepEqual(launches[1].args, [pptxPath])
  assert.equal(launches[1].options.detached, true)
  const pdf = await openExportedFile(pdfPath, 'pdf', { platform: 'win32', env, spawnImpl: fakeSpawn })
  assert.equal(pdf.opened, true)
  assert.equal(pdf.opener, 'file-association')
  assert.equal(pdf.application, 'default PDF viewer')
  assert.match(path.basename(launches[2].command).toLowerCase(), /^explorer\.exe$/)
  assert.deepEqual(launches[2].args, [pdfPath])
  assert.equal(launches.length, 3)
})

test('export protects target folders, maps converter/open failures and leaves no temporary files', async (t) => {
  const { root, lesson, deckPath, decks, workspace } = await makeExportFixture(t)
  const outside = path.join(root, 'outside.md')
  await fs.writeFile(outside, '---\nmarp: true\n---\n\n# Outside\n', 'utf8')
  const seen = []
  let runnerMode = 'fail'
  const openedCalls = []
  const opens = []
  // Built in pieces so this synthetic probe tests token redaction without
  // looking like a real stored credential in repository scans.
  const redactionProbe = ['gho', 'redaction', 'probe'].join('_')
  const exports = createExportService({
    decks,
    nodeExecutable: 'fake-node',
    openFile: async (filePath, format) => {
      openedCalls.push({ filePath, format })
      if (opens.shift() === 'throw') throw new Error('Windows could not start PowerPoint for the test')
      return { opened: true, opener: 'fake', application: 'Fake Viewer' }
    },
    runProcess: async (command, args) => {
      seen.push({ command, args })
      if (runnerMode === 'fail') return { code: 1, stdout: '', stderr: `Error: synthetic converter failure ${redactionProbe}\n`, error: '' }
      const outputPath = args[args.indexOf('--output') + 1]
      if (runnerMode === 'empty') await fs.writeFile(outputPath, '', 'utf8')
      else await fs.writeFile(outputPath, `<!DOCTYPE html><html><body>fake successful export ${runnerMode}</body></html>`, 'utf8')
      return { code: 0, stdout: '', stderr: '', error: '' }
    },
  })
  await assert.rejects(() => exports.exportDeck({ path: outside, format: 'html' }), (error) => error.code === 'outside_workspace')
  assert.equal(seen.length, 0)

  const blockedDeck = path.join(lesson, 'blocked.md')
  await fs.writeFile(blockedDeck, '---\nmarp: true\n---\n\n# Blocked\n', 'utf8')
  await fs.mkdir(path.join(lesson, 'blocked.html'))
  await assert.rejects(() => exports.exportDeck({ path: blockedDeck, format: 'html' }), (error) => error.code === 'export_target_is_directory' && error.status === 409)
  assert.equal(seen.length, 0, 'a folder conflict is detected before invoking Marp')
  assert.equal((await fs.stat(path.join(lesson, 'blocked.html'))).isDirectory(), true, 'an existing folder is never replaced')

  await assert.rejects(() => exports.exportDeck({ path: deckPath, format: 'html' }), (error) => {
    assert.equal(error.code, 'export_failed')
    assert.equal(error.status, 422)
    assert.match(error.details.detail, /synthetic converter failure/)
    assert.doesNotMatch(error.details.detail, new RegExp(redactionProbe))
    return true
  })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].command, 'fake-node')
  assert.ok(seen[0].args.includes('--allow-local-files'))
  assert.ok(seen[0].args.includes('--no-config-file'))
  assert.ok(seen[0].args.includes('--output'))
  assert.equal(seen[0].args.some((arg) => arg === '--pptx' || arg === '--pdf'), false)
  assert.equal(openedCalls.length, 0, 'no viewer is launched after a failed conversion')
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['blocked.html', 'blocked.md', 'export-demo.md', 'swatch.svg'], 'failed exports remove hidden temporary files and never touch other decks')

  runnerMode = 'ok'
  const success = await exports.exportDeck({ path: deckPath, format: 'html' })
  assert.equal(success.export.fileName, 'export-demo.html')
  assert.equal(success.export.replaced, false)
  assert.equal(success.export.opened, true)
  assert.equal(success.export.application, 'Fake Viewer')
  assert.equal(await fs.readFile(success.export.path, 'utf8'), '<!DOCTYPE html><html><body>fake successful export ok</body></html>')
  assert.equal(openedCalls.length, 1)

  // An open/locked PowerPoint makes the atomic rename fail. The export must
  // report that clearly, keep the previous file intact and clean its temp.
  runnerMode = 'locked'
  const lockedExports = createExportService({
    decks,
    nodeExecutable: 'fake-node',
    openFile: async (filePath, format) => { openedCalls.push({ filePath, format }); return { opened: true } },
    fsImpl: {
      ...fs,
      rename: async () => { throw Object.assign(new Error('EPERM: resource busy or locked, rename'), { code: 'EPERM' }) },
    },
    runProcess: async (command, args) => {
      await fs.writeFile(args[args.indexOf('--output') + 1], '<!DOCTYPE html><html><body>NEW LOCKED</body></html>', 'utf8')
      return { code: 0, stdout: '', stderr: '', error: '' }
    },
  })
  await assert.rejects(() => lockedExports.exportDeck({ path: deckPath, format: 'html' }), (error) => error.code === 'export_replace_failed' && error.status === 409 && /Close the previous version/.test(error.message))
  assert.equal(openedCalls.length, 1, 'the viewer is not launched if the new export could not replace the old one')
  assert.equal(await fs.readFile(success.export.path, 'utf8'), '<!DOCTYPE html><html><body>fake successful export ok</body></html>', 'a failed replacement keeps the previous good export')
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['blocked.html', 'blocked.md', 'export-demo.html', 'export-demo.md', 'swatch.svg'])

  runnerMode = 'empty'
  await assert.rejects(() => exports.exportDeck({ path: deckPath, format: 'html' }), (error) => error.code === 'export_failed' && error.status === 422)
  assert.deepEqual((await fs.readdir(lesson)).sort(), ['blocked.html', 'blocked.md', 'export-demo.html', 'export-demo.md', 'swatch.svg'], 'a zero-byte converter artifact is removed by finally cleanup')
  assert.equal(openedCalls.length, 1, 'the viewer is not launched for a missing/empty artifact')

  opens.push('throw')
  runnerMode = 'open-fail'
  const openFailure = await exports.exportDeck({ path: deckPath, format: 'html' })
  assert.equal(openFailure.ok, true)
  assert.equal(openFailure.export.replaced, true)
  assert.equal(openFailure.export.opened, false)
  assert.match(openFailure.export.openError, /could not start PowerPoint/)
  assert.match(await fs.readFile(openFailure.export.path, 'utf8'), /fake successful export open-fail/)
  assert.equal(await fs.access(path.join(workspace)).then(() => true, () => false), true)
})

test('POST /export validates its method and forwards path, format, editor content and auto-open choice', async (t) => {
  const calls = []
  const fakeExport = {
    async exportDeck(payload) {
      calls.push(payload)
      return { ok: true, export: { format: payload.format || 'html', fileName: 'lesson.html', path: '/tmp/lesson.html', relativePath: 'lesson.html', bytes: 123, durationMs: 4, replaced: true, opened: true, opener: 'chrome', application: 'Chrome', openError: '' } }
    },
    dispose() { calls.push({ disposed: true }) },
  }
  const handler = createMarpPreviewHandler({ getWorkspaces: () => [], exportService: fakeExport })
  const server = http.createServer((request, response) => { void handler(request, response) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    handler.dispose()
    await new Promise((resolve) => server.close(resolve))
  })
  const endpoint = `http://127.0.0.1:${server.address().port}/api/marp-preview/export`
  const post = (payload) => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  const html = await post({ path: 'lesson.md', content: '# Editor content' })
  assert.equal(html.status, 200)
  assert.equal((await html.json()).export.format, 'html')
  assert.equal((await post({ path: 'lesson.md', format: 'pptx', content: '# PPTX content' })).status, 200)
  assert.equal((await post({ path: 'lesson.md', format: 'pdf', content: '# PDF content', autoOpen: false })).status, 200)
  assert.deepEqual(calls, [
    { path: 'lesson.md', format: undefined, content: '# Editor content', autoOpen: true },
    { path: 'lesson.md', format: 'pptx', content: '# PPTX content', autoOpen: true },
    { path: 'lesson.md', format: 'pdf', content: '# PDF content', autoOpen: false },
  ])
  const wrongMethod = await fetch(endpoint)
  assert.equal(wrongMethod.status, 405)
  assert.equal((await wrongMethod.json()).code, 'method_not_allowed')
})
