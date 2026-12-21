import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createMarpPreviewHandler } from '../lib/api.js'
import { ApiError, createDeckService } from '../lib/deck-service.js'

const DECK = [
  '---',
  'marp: true',
  'theme: default',
  'paginate: true',
  '---',
  '',
  '# First slide',
  '',
  'Inline maths: $a^2 + b^2 = c^2$',
  '',
  '---',
  '',
  '# Second slide',
  '',
  'A second page.',
  '',
].join('\n')

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-preview-'))
  const workspace = path.join(root, 'workspace')
  const lesson = path.join(workspace, 'lessons', 'algebra', 'demo')
  await fs.mkdir(path.join(lesson, 'assets'), { recursive: true })
  const deckFile = path.join(lesson, 'demo.md')
  await fs.writeFile(deckFile, DECK, 'utf8')
  await fs.writeFile(path.join(lesson, 'assets', 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><circle cx="5" cy="5" r="4"/></svg>', 'utf8')
  await fs.writeFile(path.join(workspace, 'README.md'), '# Not a deck\n', 'utf8')
  await fs.writeFile(path.join(workspace, 'notes.md'), '---\nmarp: false\n---\n\n# Notes\n', 'utf8')
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const workspaces = [{ id: 'workspace-a', title: 'Maths workspace', path: workspace }]
  const service = createDeckService({ getWorkspaces: () => workspaces })
  return { root, workspace, lesson, deckFile, workspaces, service }
}

test('lists only Marp decks and provides metadata for an open deck', async (t) => {
  const { service, deckFile, workspace } = await fixture(t)
  const listed = await service.listDecks()
  assert.equal(listed.truncated, false)
  assert.equal(listed.decks.length, 1)
  assert.equal(listed.decks[0].relativePath, 'lessons/algebra/demo/demo.md')
  assert.equal(listed.decks[0].workspaceTitle, 'Maths workspace')

  const deck = await service.readDeck(deckFile)
  assert.equal(deck.content, DECK)
  assert.equal(deck.workspaceId, 'workspace-a')
  assert.equal(deck.name, 'demo.md')
  assert.match(deck.baseHref, /^\/api\/marp-preview\/assets\/workspace-a\/lessons\/algebra\/demo\/$/)
  assert.equal(deck.revision.length, 64)
  assert.equal(deck.slideCount, 2)
  assert.equal(deck.path, await fs.realpath(deckFile))
  assert.equal(path.dirname(deckFile), path.join(workspace, 'lessons', 'algebra', 'demo'))
  assert.equal(await service.terminalDirectory(deckFile), await fs.realpath(path.join(workspace, 'lessons', 'algebra', 'demo')))
})

test('refuses decks outside the registered workspaces', async (t) => {
  const { service, root } = await fixture(t)
  const outside = path.join(root, 'outside.md')
  await fs.writeFile(outside, DECK, 'utf8')
  await assert.rejects(
    () => service.readDeck(outside),
    (error) => error instanceof ApiError && error.code === 'outside_workspace' && error.status === 403,
  )
  await assert.rejects(
    () => service.terminalDirectory(outside),
    (error) => error instanceof ApiError && error.code === 'outside_workspace' && error.status === 403,
  )
})

test('save is exact, revision checked, and a stale save does not touch the file', async (t) => {
  const { service, deckFile } = await fixture(t)
  const before = await service.readDeck(deckFile)
  const nextContent = before.content.replace('A second page.', 'A revised second page.')
  const saved = await service.saveDeck({
    path: deckFile,
    content: nextContent,
    expectedRevision: before.revision,
  })
  assert.notEqual(saved.revision, before.revision)
  assert.equal(await fs.readFile(deckFile, 'utf8'), nextContent)

  await assert.rejects(
    () => service.saveDeck({
      path: deckFile,
      content: before.content,
      expectedRevision: before.revision,
    }),
    (error) => error instanceof ApiError && error.code === 'conflict' && error.status === 409
      && error.details.revision === saved.revision,
  )
  assert.equal(await fs.readFile(deckFile, 'utf8'), nextContent)
  const entries = await fs.readdir(path.dirname(deckFile))
  assert.equal(entries.some((name) => name.endsWith('.marp-preview.tmp')), false)
})

test('change detection sees only the slide that changed', async (t) => {
  const { service, deckFile } = await fixture(t)
  const before = await service.readDeck(deckFile)
  const after = await service.readDeck(deckFile)
  assert.equal(after.revision, before.revision)
  await service.saveDeck({
    path: deckFile,
    content: before.content.replace(
      'A second page.',
      'A second page.\n\nNew line on slide two.',
    ),
    expectedRevision: before.revision,
  })
  const changed = await service.revisionOf(deckFile)
  assert.notEqual(changed.revision, before.revision)
})

test('render document includes KaTeX, base href, the Marp slides, and frame helpers', async (t) => {
  const { service, deckFile } = await fixture(t)
  const result = await service.renderDeck({ path: deckFile })
  assert.equal(result.slideCount, 2)
  assert.match(result.html, /^<!doctype html>/i)
  assert.match(result.html, /<base href="\/api\/marp-preview\/assets\/workspace-a\/lessons\/algebra\/demo\/">/)
  assert.match(result.html, /class="katex"/)
  assert.match(result.html, /First slide/)
  assert.match(result.html, /Second slide/)
  assert.match(result.html, /data-marp-preview-ready/)
  assert.match(result.html, /dsh-marp-live-preview-frame/)
  assert.match(result.html, /\/api\/marp-preview\/katex-fonts\//)
})

test('assets stay inside the workspace and KaTeX fonts come from the installed package', async (t) => {
  const { service } = await fixture(t)
  const asset = await service.readAsset('workspace-a', 'lessons/algebra/demo/assets/dot.svg')
  assert.equal(asset.contentType, 'image/svg+xml; charset=utf-8')
  assert.match(asset.buffer.toString('utf8'), /<circle/)
  await assert.rejects(
    () => service.readAsset('workspace-a', '../outside.md'),
    (error) => error instanceof ApiError && error.code === 'outside_workspace',
  )
  await assert.rejects(
    () => service.readAsset('nope', 'anything'),
    (error) => error instanceof ApiError && error.code === 'workspace_not_found',
  )
  const font = await service.readKatexFont('KaTeX_Main-Regular.woff2')
  assert.equal(font.contentType, 'font/woff2')
  assert.ok(font.buffer.length > 1000)
  await assert.rejects(
    () => service.readKatexFont('../package.json'),
    (error) => error instanceof ApiError && error.code === 'font_not_found',
  )
})

test('HTTP API serves decks, render, assets, save, conflicts and 404s', async (t) => {
  const { deckFile, lesson, root, workspaces } = await fixture(t)
  const terminalCalls = []
  let terminalFailure = null
  const handler = createMarpPreviewHandler({
    getWorkspaces: () => workspaces,
    openTerminal: async (directory) => {
      if (terminalFailure) throw terminalFailure
      terminalCalls.push(directory)
      return { launcher: 'test-terminal' }
    },
  })
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const address = server.address()
  assert.notEqual(address, null)
  const origin = `http://127.0.0.1:${address.port}`
  const endpoint = `${origin}/api/marp-preview`
  const post = (route, body) => fetch(`${endpoint}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const decksResponse = await fetch(`${endpoint}/decks`)
  assert.equal(decksResponse.status, 200)
  const decks = await decksResponse.json()
  assert.equal(decks.ok, true)
  assert.equal(decks.decks.length, 1)

  const deckResponse = await fetch(`${endpoint}/deck?path=${encodeURIComponent(deckFile)}`)
  assert.equal(deckResponse.status, 200)
  const deck = (await deckResponse.json()).deck
  assert.equal(deck.slideCount, 2)

  const renderResponse = await post('/render', { path: deck.path, content: deck.content })
  assert.equal(renderResponse.status, 200)
  const render = await renderResponse.json()
  assert.equal(render.ok, true)
  assert.match(render.html, /First slide/)

  const assetResponse = await fetch(`${endpoint}/assets/workspace-a/lessons/algebra/demo/assets/dot.svg`)
  assert.equal(assetResponse.status, 200)
  assert.match(await assetResponse.text(), /<circle/)

  const fontResponse = await fetch(`${endpoint}/katex-fonts/KaTeX_Main-Regular.woff2`)
  assert.equal(fontResponse.status, 200)
  assert.equal(fontResponse.headers.get('content-type'), 'font/woff2')

  const newContent = deck.content.replace('First slide', 'First slide edited')
  const saveResponse = await post('/save', {
    path: deck.path,
    content: newContent,
    expectedRevision: deck.revision,
  })
  assert.equal(saveResponse.status, 200)
  const saved = await saveResponse.json()
  assert.equal(saved.ok, true)
  assert.equal(await fs.readFile(deckFile, 'utf8'), newContent)

  const staleResponse = await post('/save', {
    path: deck.path,
    content: deck.content,
    expectedRevision: deck.revision,
  })
  assert.equal(staleResponse.status, 409)
  const stale = await staleResponse.json()
  assert.equal(stale.code, 'conflict')
  assert.equal(stale.revision, saved.revision)

  const terminalResponse = await post('/terminal', { path: deck.path })
  assert.equal(terminalResponse.status, 200)
  assert.deepEqual(await terminalResponse.json(), {
    ok: true,
    directory: await fs.realpath(lesson),
    launcher: 'test-terminal',
  })
  assert.deepEqual(terminalCalls, [await fs.realpath(lesson)])
  assert.equal((await fetch(`${endpoint}/terminal`)).status, 405)

  const outsideDeck = path.join(root, 'outside-terminal.md')
  await fs.writeFile(outsideDeck, DECK, 'utf8')
  const outsideTerminal = await post('/terminal', { path: outsideDeck })
  assert.equal(outsideTerminal.status, 403)
  assert.equal((await outsideTerminal.json()).code, 'outside_workspace')
  assert.equal(terminalCalls.length, 1)

  terminalFailure = new Error('No test terminal available')
  const failedTerminal = await post('/terminal', { path: deck.path })
  assert.equal(failedTerminal.status, 503)
  assert.equal((await failedTerminal.json()).code, 'terminal_unavailable')
  terminalFailure = null

  const filesResponse = await fetch(`${endpoint}/files`)
  assert.equal(filesResponse.status, 200)
  const filesPayload = await filesResponse.json()
  assert.equal(filesPayload.workspace.title, 'Maths workspace')
  assert.ok(filesPayload.entries.some((entry) => entry.relativePath === 'lessons/algebra/demo/assets/dot.svg'))

  const newDeckResponse = await post('/new-deck', { path: 'lessons/algebra/api-created/api-created.md' })
  assert.equal(newDeckResponse.status, 201)
  const newlyCreated = (await newDeckResponse.json()).deck
  assert.equal(newlyCreated.name, 'api-created.md')
  assert.match(newlyCreated.content, /marp: true/)

  const badResponse = await fetch(`${endpoint}/not-a-route`)
  assert.equal(badResponse.status, 404)
})

test('CRLF decks round-trip through browser-normalised LF without rewriting line endings', async (t) => {
  const { service, deckFile } = await fixture(t)
  const crlf = DECK.replace(/\n/g, '\r\n')
  await fs.writeFile(deckFile, crlf, 'utf8')

  const opened = await service.readDeck(deckFile)
  assert.equal(opened.eol, '\r\n')
  assert.equal(opened.content.includes('\r'), false)
  assert.equal(opened.content, DECK)

  const edited = DECK.replace('A second page.', 'A revised second page.')
  const saved = await service.saveDeck({ path: deckFile, content: edited, expectedRevision: opened.revision })
  const onDisk = await fs.readFile(deckFile, 'utf8')
  assert.equal(onDisk, edited.replace(/\n/g, '\r\n'))
  assert.equal(onDisk.includes('A revised second page.'), true)
  assert.equal(/(?<!\r)\n/.test(onDisk), false)

  const reopened = await service.readDeck(deckFile)
  assert.equal(reopened.content, edited)
  assert.equal(reopened.revision, saved.revision)
  assert.equal((await service.revisionOf(deckFile)).revision, saved.revision)
})

test('LF decks stay LF after an edit', async (t) => {
  const { service, deckFile } = await fixture(t)
  const opened = await service.readDeck(deckFile)
  assert.equal(opened.eol, '\n')
  const saved = await service.saveDeck({
    path: deckFile,
    content: opened.content.replace('Second slide', 'Second slide edited'),
    expectedRevision: opened.revision,
  })
  const onDisk = await fs.readFile(deckFile, 'utf8')
  assert.equal(onDisk.includes('\r'), false)
  assert.equal((await service.revisionOf(deckFile)).revision, saved.revision)
})

test('concurrent saves built on the same revision accept one winner and refuse the rest', async (t) => {
  const { service, deckFile } = await fixture(t)
  const opened = await service.readDeck(deckFile)
  const variants = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    .map((tag) => `${opened.content}\n<!-- concurrent ${tag} -->\n`)
  const results = await Promise.allSettled(variants.map((content) => service.saveDeck({
    path: deckFile,
    content,
    expectedRevision: opened.revision,
  })))
  const winners = results.map((result, index) => (result.status === 'fulfilled' ? index : -1)).filter((index) => index >= 0)
  const conflicts = results.filter((result) => result.status === 'rejected' && result.reason?.code === 'conflict')
  assert.equal(winners.length, 1)
  assert.equal(conflicts.length, variants.length - 1)
  const onDisk = await fs.readFile(deckFile, 'utf8')
  assert.equal(onDisk, variants[winners[0]])
  assert.equal((await fs.readdir(path.dirname(deckFile))).some((name) => name.endsWith('.marp-preview.tmp')), false)
})

test('raw HTML is enabled only for decks opting in with html: true', async (t) => {
  const { service, lesson } = await fixture(t)
  await fs.writeFile(path.join(lesson, 'assets', 'activity.html'), '<button>Activity</button>', 'utf8')
  const rawDeck = path.join(lesson, 'raw.md')
  const rawSource = [
    '---',
    'marp: true',
    'html: true',
    'math: katex',
    '---',
    '',
    '# Raw HTML fixture',
    '',
    '<iframe src="assets/activity.html" title="Activity"></iframe>',
    '',
    '---',
    '<!-- multi-line note with a divider-like line:',
    '---',
    'this is still the second raw slide -->',
    '# Second raw slide',
    '',
  ].join('\n')
  await fs.writeFile(rawDeck, rawSource, 'utf8')
  const rendered = await service.renderDeck({ path: rawDeck })
  assert.equal(rendered.slideCount, 2)
  assert.match(rendered.html, /<iframe[^>]+src="assets\/activity\.html"/)

  const plainSource = rawSource.replace('html: true\n', '')
  const plain = await service.renderDeck({ path: rawDeck, content: plainSource })
  assert.equal(plain.slideCount, 2)
  assert.doesNotMatch(plain.html, /<iframe/)
})

test('assets are read with same-origin URLs and HTML assets get sandbox CSP', async (t) => {
  const { lesson, workspaces } = await fixture(t)
  await fs.writeFile(path.join(lesson, 'assets', 'activity.html'), '<button>Activity</button>', 'utf8')
  const handler = createMarpPreviewHandler({ getWorkspaces: () => workspaces })
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const address = server.address()
  assert.notEqual(address, null)
  const endpoint = `http://127.0.0.1:${address.port}/api/marp-preview`
  const activity = await fetch(`${endpoint}/assets/workspace-a/lessons/algebra/demo/assets/activity.html`)
  assert.equal(activity.status, 200)
  assert.match(activity.headers.get('content-security-policy') ?? '', /sandbox allow-scripts/)
  assert.match(await activity.text(), /Activity/)
  const svg = await fetch(`${endpoint}/assets/workspace-a/lessons/algebra/demo/assets/dot.svg`)
  assert.equal(svg.headers.get('content-security-policy'), null)
})

test('the explorer file listing is recursive and includes non-deck files while skipping hidden and vendored folders', async (t) => {
  const { service, lesson } = await fixture(t)
  await fs.mkdir(path.join(lesson, 'nested', 'deeper'), { recursive: true })
  await fs.writeFile(path.join(lesson, 'assets', 'notes.txt'), 'support notes\n', 'utf8')
  await fs.writeFile(path.join(lesson, 'nested', 'deeper', 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>', 'utf8')
  await fs.mkdir(path.join(lesson, 'node_modules'), { recursive: true })
  await fs.writeFile(path.join(lesson, 'node_modules', 'ignored.md'), DECK, 'utf8')
  await fs.mkdir(path.join(lesson, '.secret'), { recursive: true })
  await fs.writeFile(path.join(lesson, '.secret', 'hidden.md'), DECK, 'utf8')

  const listing = await service.listFiles()
  const relativePaths = listing.entries.map((entry) => entry.relativePath)
  assert.equal(listing.workspace?.title, 'Maths workspace')
  assert.equal(listing.truncated, false)
  for (const expected of [
    'lessons/algebra/demo/demo.md',
    'lessons/algebra/demo/assets/dot.svg',
    'lessons/algebra/demo/assets/notes.txt',
    'lessons/algebra/demo/nested/deeper/diagram.svg',
    'README.md',
    'notes.md',
  ]) assert.ok(relativePaths.includes(expected), `Missing explorer entry: ${expected}`)
  assert.ok(listing.entries.some((entry) => entry.kind === 'folder' && entry.relativePath === 'lessons/algebra/demo/nested/deeper'))
  assert.equal(listing.entries.find((entry) => entry.relativePath === 'lessons/algebra/demo/demo.md').markdown, true)
  assert.equal(listing.entries.find((entry) => entry.relativePath === 'lessons/algebra/demo/assets/dot.svg').markdown, false)
  assert.equal(relativePaths.some((name) => name.includes('node_modules') || name.includes('.secret')), false)
})

test('createDeck makes a unique starter Markdown file below the workspace and refuses invalid or existing paths', async (t) => {
  const { service, workspace, deckFile } = await fixture(t)
  const created = await service.createDeck({ path: 'lessons/algebra/new-lesson/new-lesson.md' })
  assert.equal(created.deck.name, 'new-lesson.md')
  assert.equal(created.deck.path, await fs.realpath(path.join(workspace, 'lessons', 'algebra', 'new-lesson', 'new-lesson.md')))
  assert.match(created.deck.content, /^---\nmarp: true\ntheme: default/)
  assert.match(created.deck.content, /header: "New lesson"/)
  assert.match(created.deck.content, /# New lesson/)
  assert.equal(created.deck.slideCount, 2)
  assert.equal(await fs.readFile(created.deck.path, 'utf8'), created.deck.content)

  await assert.rejects(
    () => service.createDeck({ path: 'lessons/algebra/new-lesson/new-lesson.md' }),
    (error) => error instanceof ApiError && error.code === 'already_exists' && error.status === 409,
  )
  for (const invalid of ['', '../escape.md', 'C:\\absolute.md', 'lessons/../../escape.md', '.hidden/deck.md', 'nested/bad:name.md']) {
    await assert.rejects(
      () => service.createDeck({ path: invalid }),
      (error) => error instanceof ApiError && error.code === 'invalid_path' && error.status === 400,
      `Expected invalid new-deck path to be refused: ${invalid}`,
    )
  }
  await assert.rejects(
    () => service.createDeck({ path: 'README.md' }),
    (error) => error instanceof ApiError && error.code === 'already_exists',
  )
  assert.equal(await fs.readFile(deckFile, 'utf8'), DECK)

  const withoutExtension = await service.createDeck({ path: 'lessons/algebra/extensionless' })
  assert.equal(withoutExtension.deck.name, 'extensionless.md')
})

test('createDeck copies non-empty starter templates from the home folder, prefers starter-lesson, and falls back when only an empty template exists', async (t) => {
  const { service, workspace, deckFile } = await fixture(t)
  const templates = path.join(workspace, 'context', 'templates')
  await fs.mkdir(templates, { recursive: true })
  await fs.writeFile(path.join(templates, 'starter-lesson.md'), '', 'utf8')
  const minimal = [
    '---', 'marp: true', 'theme: default', 'header: "Short learning objective"', '---', '',
    '<style>section { background: #F6F1E8; }</style>', '',
    '<!-- FILL: replace this example -->', '# Template one-off starter', '',
    '---', '', '# Second template slide', '',
  ].join('\r\n')
  await fs.writeFile(path.join(templates, 'starter-minimal.md'), minimal, 'utf8')

  const fromMinimal = await service.createDeck({ path: 'lessons/algebra/from-template/from-template.md' })
  assert.equal(fromMinimal.deck.content, minimal.replace(/\r\n/g, '\n'))
  assert.equal(fromMinimal.deck.content.includes('Start building this deck here'), false)
  assert.equal(fromMinimal.deck.slideCount, 2)
  assert.equal(await fs.readFile(deckFile, 'utf8'), DECK)

  const fullLesson = ['---', 'marp: true', '---', '', '<style>/* full lesson starter */</style>', '', '# Full lesson starter', ''].join('\n')
  await fs.writeFile(path.join(templates, 'starter-lesson.md'), fullLesson, 'utf8')
  const fromLesson = await service.createDeck({ path: 'lessons/algebra/from-full/from-full.md' })
  assert.equal(fromLesson.deck.content, fullLesson)
  assert.equal(fromLesson.deck.slideCount, 1)
})

test('only the explicitly chosen home folder is in scope; blank, unknown and switched selections never leak other workspaces', async (t) => {
  const { root, workspace, workspaces } = await fixture(t)
  const otherRoot = path.join(root, 'other-project')
  await fs.mkdir(otherRoot, { recursive: true })
  await fs.writeFile(path.join(otherRoot, 'outside-deck.md'), DECK, 'utf8')
  workspaces[0] = { ...workspaces[0], title: 'SampleDecks' }
  workspaces.push({ id: 'other', title: 'Another project', path: otherRoot })
  let selected = null
  const scoped = createDeckService({ getWorkspaces: () => workspaces, getHomeWorkspaceId: () => selected })

  // A fresh profile has no chosen home: every deck operation starts blank.
  assert.equal((await scoped.listDecks()).decks.length, 0)
  assert.deepEqual(await scoped.listFiles(), { workspace: null, entries: [], truncated: false })
  await assert.rejects(
    () => scoped.readDeck(path.join(workspace, 'lessons/algebra/demo/demo.md')),
    (error) => error instanceof ApiError && error.code === 'outside_workspace',
  )
  await assert.rejects(
    () => scoped.createDeck({ path: 'lessons/blocked/blocked.md' }),
    (error) => error instanceof ApiError && error.code === 'workspace_not_found',
  )
  selected = 'unknown-workspace'
  assert.equal((await scoped.listDecks()).decks.length, 0)
  assert.equal((await scoped.listFiles()).workspace, null)

  selected = 'workspace-a'

  const listed = await scoped.listDecks()
  assert.ok(listed.decks.length > 0)
  assert.equal(listed.decks.every((deck) => deck.workspaceTitle === 'SampleDecks'), true)
  assert.equal(listed.decks.some((deck) => deck.path.includes('other-project')), false)

  const files = await scoped.listFiles()
  assert.equal(files.workspace.title, 'SampleDecks')
  assert.ok(files.entries.some((entry) => entry.relativePath === 'lessons/algebra/demo/demo.md'))
  assert.equal(files.entries.some((entry) => entry.relativePath.includes('other-project') || entry.relativePath === 'outside-deck.md'), false)

  await assert.rejects(
    () => scoped.readDeck(path.join(otherRoot, 'outside-deck.md')),
    (error) => error instanceof ApiError && error.code === 'outside_workspace',
  )
  const created = await scoped.createDeck({ path: 'lessons/scoped-demo/scoped-demo.md' })
  assert.equal(created.deck.workspaceTitle, 'SampleDecks')
  assert.equal(path.dirname(created.deck.path), await fs.realpath(path.join(workspace, 'lessons', 'scoped-demo')))
  assert.equal(created.deck.slideCount, 2)

  // Switching home immediately drops the previous workspace from every route.
  selected = 'other'
  const otherDecks = await scoped.listDecks()
  assert.deepEqual(otherDecks.decks.map((deck) => deck.name), ['outside-deck.md'])
  assert.equal(otherDecks.decks[0].workspaceTitle, 'Another project')
  assert.equal((await scoped.listFiles()).workspace.title, 'Another project')
  await assert.rejects(
    () => scoped.readDeck(path.join(workspace, 'lessons/algebra/demo/demo.md')),
    (error) => error instanceof ApiError && error.code === 'outside_workspace',
  )
  assert.equal((await scoped.availableWorkspaces()).length, 2)
})
