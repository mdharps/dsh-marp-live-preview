import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createMarpPreviewHandler } from '../lib/api.js'
import { EXAMPLE_TOUR_RELATIVE_PATH } from '../lib/deck-service.js'

const deckSource = (title) => [
  '---',
  'marp: true',
  'theme: default',
  'paginate: true',
  '---',
  '',
  `# ${title}`,
  '',
  'One slide is enough for this home-folder API test.',
  '',
].join('\n')

async function makeHost(t, { initialHomeWorkspaceId = null } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-home-'))
  const homeA = path.join(root, 'Course slides')
  const homeB = path.join(root, 'Club decks')
  const deckA = path.join(homeA, 'units', 'first', 'first.md')
  const deckB = path.join(homeB, 'welcome.md')
  await fs.mkdir(path.dirname(deckA), { recursive: true })
  await fs.mkdir(homeB, { recursive: true })
  await fs.writeFile(deckA, deckSource('Course first deck'), 'utf8')
  await fs.writeFile(path.join(path.dirname(deckA), 'pic.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="3"/></svg>', 'utf8')
  await fs.writeFile(deckB, deckSource('Club welcome deck'), 'utf8')
  const pdfB = path.join(homeB, 'worksheet.pdf')
  await fs.writeFile(pdfB, '%PDF-1.4\n%%EOF\n', 'ascii')
  const workspaces = [
    { id: 'home-a', title: 'Course slides', path: homeA },
    { id: 'home-b', title: 'Club decks', path: homeB },
  ]
  const terminalCalls = []
  const handler = createMarpPreviewHandler({
    getWorkspaces: () => workspaces,
    initialHomeWorkspaceId,
    openTerminal: async (directory) => { terminalCalls.push(directory); return { launcher: 'test-terminal' } },
  })
  const server = http.createServer((request, response) => { void handler(request, response) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    handler.dispose()
    await fs.rm(root, { recursive: true, force: true })
  })
  const endpoint = `http://127.0.0.1:${server.address().port}/api/marp-preview`
  const request = async (route, { method = 'GET', body } = {}) => {
    const response = await fetch(endpoint + route, {
      method,
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) return { status: response.status, json: await response.json() }
    return { status: response.status, json: null, text: await response.text(), contentType }
  }
  return { root, homeA: await fs.realpath(homeA), homeB: await fs.realpath(homeB), deckA, deckB, pdfB, workspaces, terminalCalls, request }
}

test('a fresh Host opens blank with no implicit home, scans nothing until selection, and lists only that home', async (t) => {
  const { root, homeA, homeB, deckA, deckB, pdfB, request } = await makeHost(t)
  const initial = await request('/home')
  assert.equal(initial.status, 200)
  assert.equal(initial.json.home, null)
  assert.deepEqual(initial.json.workspaces.map((item) => item.id), ['home-a', 'home-b'])
  assert.equal(initial.json.workspaces[0].path, homeA)

  assert.deepEqual(await request('/decks'), { status: 200, json: { ok: true, decks: [], truncated: false } })
  assert.deepEqual(await request('/files'), { status: 200, json: { ok: true, workspace: null, entries: [], truncated: false } })
  assert.equal((await request(`/deck?path=${encodeURIComponent(deckA)}`)).status, 403)
  assert.equal((await request(`/revision?path=${encodeURIComponent(deckA)}`)).status, 403)
  assert.equal((await request('/render', { method: 'POST', body: { path: deckA } })).status, 403)
  assert.equal((await request('/example', { method: 'POST' })).json.code, 'workspace_not_found')
  assert.equal((await request(`/assets/home-a/units/first/pic.svg`)).json.code, 'workspace_not_found')
  assert.equal((await request('/terminal', { method: 'POST', body: { path: deckA } })).status, 403)
  await assert.rejects(() => fs.access(path.join(homeA, 'plugin-tour')), { code: 'ENOENT' })

  assert.equal((await request('/home', { method: 'POST', body: {} })).json.code, 'invalid_home')
  assert.equal((await request('/home', { method: 'POST', body: { workspaceId: 'missing' } })).status, 404)
  assert.equal((await request('/home', { method: 'PUT', body: { workspaceId: 'home-a' } })).status, 405)

  const chosenA = await request('/home', { method: 'POST', body: { workspaceId: 'home-a' } })
  assert.equal(chosenA.status, 200)
  assert.equal(chosenA.json.home.id, 'home-a')
  const listedA = await request('/decks')
  assert.deepEqual(listedA.json.decks.map((deck) => deck.relativePath), ['units/first/first.md'])
  const filesA = await request('/files')
  assert.equal(filesA.json.workspace.title, 'Course slides')
  assert.ok(filesA.json.entries.some((entry) => entry.relativePath === 'units/first/first.md'))
  assert.equal((await request(`/deck?path=${encodeURIComponent(deckA)}`)).status, 200)
  const assetAfter = await request(`/assets/home-a/units/first/pic.svg`)
  assert.equal(assetAfter.status, 200)
  assert.match(assetAfter.contentType, /image\/svg\+xml/)
  assert.match(assetAfter.text, /<svg/)
  assert.equal((await request('/render', { method: 'POST', body: { path: deckA } })).json.slideCount, 1)
  assert.equal((await request(`/deck?path=${encodeURIComponent(deckB)}`)).status, 403)
  assert.equal((await request(`/pdf?path=${encodeURIComponent(pdfB)}`)).status, 403)

  // Choosing another folder immediately replaces the entire scope.
  const chosenB = await request('/home', { method: 'POST', body: { workspaceId: 'home-b' } })
  assert.equal(chosenB.json.home.id, 'home-b')
  assert.deepEqual((await request('/decks')).json.decks.map((deck) => deck.name), ['welcome.md'])
  assert.equal((await request('/files')).json.workspace.title, 'Club decks')
  assert.equal((await request(`/deck?path=${encodeURIComponent(deckA)}`)).status, 403)
  assert.equal((await request(`/deck?path=${encodeURIComponent(deckB)}`)).status, 200)

  // Clearing the home returns to a blank panel.
  const cleared = await request('/home', { method: 'POST', body: { workspaceId: null } })
  assert.equal(cleared.status, 200)
  assert.equal(cleared.json.home, null)
  assert.deepEqual((await request('/decks')).json.decks, [])
  assert.equal((await request('/files')).json.workspace, null)
})

test('the optional example tour is created only by an explicit POST inside the chosen home and is reused without overwriting', async (t) => {
  const { root, homeA, deckA, request } = await makeHost(t)
  await request('/home', { method: 'POST', body: { workspaceId: 'home-a' } })
  const target = path.join(homeA, ...EXAMPLE_TOUR_RELATIVE_PATH.split('/'))
  await assert.rejects(() => fs.access(target), { code: 'ENOENT' })
  assert.equal((await request('/example')).status, 405)

  const created = await request('/example', { method: 'POST' })
  assert.equal(created.status, 200)
  assert.equal(created.json.created, true)
  assert.equal(created.json.deck.path, target)
  assert.equal(created.json.deck.relativePath, EXAMPLE_TOUR_RELATIVE_PATH)
  assert.equal(created.json.deck.workspaceId, 'home-a')
  assert.ok(created.json.deck.slideCount >= 7)
  for (const phrase of ['guided tour', 'Edit here, see it there', 'Move around the deck', 'Export a finished deck', 'GitHub', 'New deck', 'Switch home']) {
    assert.ok(created.json.deck.content.includes(phrase), `tour explains ${phrase}`)
  }
  assert.equal((await request('/decks')).json.decks.some((deck) => deck.path === target), true)
  assert.equal(path.dirname(deckA), path.join(homeA, 'units', 'first'))
  assert.equal(path.relative(root, target).startsWith('Course slides'), true)

  // Opening the tour again never clobbers a user's edits.
  const edited = created.json.deck.content.replace('# Marp live preview', '# My edited tour')
  await fs.writeFile(target, edited, 'utf8')
  const again = await request('/example', { method: 'POST' })
  assert.equal(again.status, 200)
  assert.equal(again.json.created, false)
  assert.equal(again.json.deck.content, edited)
  assert.equal((await request('/decks')).json.decks.length, 2)
})
