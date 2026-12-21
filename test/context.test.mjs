import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { apply } from '../index.js'

async function contextHost(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-context-'))
  const workspace = path.join(root, 'SampleDecks')
  const lesson = path.join(workspace, 'lessons', 'algebra', 'demo')
  await fs.mkdir(lesson, { recursive: true })
  const deckFile = path.join(lesson, 'demo.md')
  await fs.writeFile(deckFile, '---\nmarp: true\ntheme: default\n---\n\n# Demo\n', 'utf8')
  const workspaces = [{ id: 'workspace-a', title: 'SampleDecks', path: workspace }]
  let preStep
  const routes = []
  const ctx = {
    effect(fn) { return fn() },
    logger: { error() {} },
    webServer: { register(route) { routes.push(route); return () => {} } },
    get(name) { return name === 'workspaceRegistry' ? { list: () => workspaces } : undefined },
    on(event, listener) { if (event === 'agent/pre-step') preStep = listener; return () => {} },
  }
  apply(ctx)
  assert.equal(typeof preStep, 'function')
  assert.equal(routes.length, 1)
  const server = http.createServer((request, response) => { void routes[0].handler(request, response) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await fs.rm(root, { recursive: true, force: true })
  })
  const endpoint = `http://127.0.0.1:${server.address().port}`
  const beforeHome = await (await fetch(`${endpoint}/api/marp-preview/decks`)).json()
  assert.deepEqual(beforeHome.decks, [], 'the installed Host entry must open with no home and no decks')
  const chosen = await fetch(`${endpoint}/api/marp-preview/home`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId: 'workspace-a' }),
  })
  assert.equal(chosen.status, 200)
  return { endpoint, preStep, workspace, deckFile }
}

async function setContext(endpoint, payload) {
  return fetch(`${endpoint}/api/marp-preview/session-context`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

test('agent/pre-step adds read-only deck context only to mapped Sessions and only for genuine user messages', async (t) => {
  const { endpoint, preStep, workspace, deckFile } = await contextHost(t)
  const mapped = await setContext(endpoint, { sessionId: 'session-one', path: deckFile })
  assert.equal(mapped.status, 200)
  assert.equal((await mapped.json()).ok, true)

  const user = { id: 'user-1', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Explain this slide' }] }
  const reminder = { id: 'reminder-1', role: 'user', source: { kind: 'runtime-context' }, content: [{ type: 'text', text: '<system-reminder>current session</system-reminder>' }] }
  const proposal = { kind: 'enter', messages: [user, reminder] }
  const decision = await preStep({ agent: { id: 'session-one' } }, async () => proposal)
  assert.equal(decision.kind, 'enter')
  assert.equal(decision.messages.length, 3)
  assert.equal(decision.messages[0], user)
  assert.equal(decision.messages[2], reminder)
  const injected = decision.messages[1]
  assert.equal(injected.role, 'user')
  assert.equal(injected.source.kind, 'user')
  assert.match(injected.id, /^marp-live-context-/)
  assert.notEqual(injected.id, user.id)
  assert.match(injected.content[0].text, /<marp-live-context>/)
  assert.match(injected.content[0].text, /lessons\/algebra\/demo\/demo\.md/)
  assert.match(injected.content[0].text, /this slide/i)
  assert.equal(proposal.messages.length, 2, 'the original pre-step message array is not mutated')

  const unrelated = await preStep({ agent: { id: 'session-other' } }, async () => ({ kind: 'enter', messages: [user] }))
  assert.equal(unrelated.messages.length, 1)
  assert.equal(unrelated.messages[0], user)

  const reminderOnly = await preStep({ agent: { id: 'session-one' } }, async () => ({ kind: 'enter', messages: [reminder] }))
  assert.equal(reminderOnly.messages.length, 1, 'runtime context alone never receives the deck block')

  const rejected = { kind: 'reject' }
  assert.equal(await preStep({ agent: { id: 'session-one' } }, async () => rejected), rejected)

  const cleared = await setContext(endpoint, { sessionId: 'session-one', path: null })
  assert.equal(cleared.status, 200)
  const afterClear = await preStep({ agent: { id: 'session-one' } }, async () => ({ kind: 'enter', messages: [user] }))
  assert.equal(afterClear.messages.length, 1)
})

test('session-context validates its session id and deck path through the scoped workspace', async (t) => {
  const { endpoint, deckFile, workspace } = await contextHost(t)
  const missing = await setContext(endpoint, { sessionId: ' ', path: deckFile })
  assert.equal(missing.status, 400)
  assert.equal((await missing.json()).code, 'invalid_session')

  const outside = path.join(path.dirname(workspace), 'outside.md')
  await fs.writeFile(outside, '---\nmarp: true\n---\n\n# Outside\n', 'utf8')
  const denied = await setContext(endpoint, { sessionId: 'session-two', path: outside })
  assert.equal(denied.status, 403)
  assert.equal((await denied.json()).code, 'outside_workspace')

  const getInstead = await fetch(`${endpoint}/api/marp-preview/session-context?sessionId=x&path=${encodeURIComponent(deckFile)}`)
  assert.equal(getInstead.status, 405)
})
