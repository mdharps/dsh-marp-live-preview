import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { apply, inject } from '../index.js'

async function contextHost(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-context-'))
  const workspace = path.join(root, 'SampleDecks')
  const lesson = path.join(workspace, 'lessons', 'algebra', 'demo')
  await fs.mkdir(lesson, { recursive: true })
  const deckFile = path.join(lesson, 'demo.md')
  await fs.writeFile(deckFile, '---\nmarp: true\ntheme: default\n---\n\n# Demo\n', 'utf8')
  const workspaces = [{ id: 'workspace-a', title: 'SampleDecks', path: workspace }]
  const listeners = []
  const promptContexts = []
  const routes = []
  const ctx = {
    effect(fn) { return fn() },
    logger: { error() {} },
    webServer: { register(route) { routes.push(route); return () => {} } },
    get(name) { return name === 'workspaceRegistry' ? { list: () => workspaces } : undefined },
    on(event, listener) { listeners.push([event, listener]); return () => {} },
    systemPrompt: { context(definition) { promptContexts.push(definition); return () => {} } },
  }
  apply(ctx)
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
  return { endpoint, listeners, promptContexts, workspace, deckFile }
}

test('the Host entry registers no prompt context, agent hook or synthetic user-message interceptor', async (t) => {
  const { listeners, promptContexts } = await contextHost(t)
  assert.deepEqual(inject, ['webServer'], 'the plugin must not depend on DSH prompt assembly')
  assert.deepEqual(listeners, [], 'the plugin must not register agent/pre-step or other agent listeners')
  assert.deepEqual(promptContexts, [], 'the plugin must not add runtime or system prompt context')
})

test('the removed session-context endpoint is not exposed; only explicit home/deck APIs remain', async (t) => {
  const { endpoint, deckFile } = await contextHost(t)
  const post = await fetch(`${endpoint}/api/marp-preview/session-context`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-one', path: deckFile }),
  })
  assert.equal(post.status, 404)
  assert.equal((await post.json()).code, 'not_found')
  const getInstead = await fetch(`${endpoint}/api/marp-preview/session-context?sessionId=x&path=${encodeURIComponent(deckFile)}`)
  assert.equal(getInstead.status, 404)
  assert.equal((await getInstead.json()).code, 'not_found')
  const deck = await (await fetch(`${endpoint}/api/marp-preview/deck?path=${encodeURIComponent(deckFile)}`)).json()
  assert.equal(deck.ok, true)
  assert.equal(deck.deck.name, 'demo.md')
})
