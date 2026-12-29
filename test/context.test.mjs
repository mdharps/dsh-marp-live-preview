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
  // DSH 0.4 workspace shape: the directory lives on the default environment,
  // not on the Workspace record itself.
  const environments = new Map([['env-a', { id: 'env-a', resources: [{ kind: 'dir', path: workspace }] }]])
  const workspaces = [{ id: 'workspace-a', title: 'SampleDecks', defaultEnvironmentId: 'env-a' }]
  const workspaceRegistry = {
    list: () => workspaces,
    environments: {
      mainDirectory(id) {
        const environment = environments.get(id)
        if (!environment) throw new Error(`unknown environment ${id}`)
        return environment.resources[0].path
      },
    },
  }
  const listeners = []
  const promptContexts = []
  const tools = []
  const routes = []
  const agents = new Map()
  const ctx = {
    effect(fn) { return fn() },
    logger: { error() {} },
    webServer: { register(route) { routes.push(route); return () => {} } },
    get(name) { return name === 'workspaceRegistry' ? workspaceRegistry : undefined },
    agents: { get: (sessionId) => agents.get(sessionId) },
    on(event, listener) { listeners.push([event, listener]); return () => {} },
    tools: { register(definition) { tools.push(definition); return () => {} } },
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
  return { endpoint, listeners, promptContexts, tools, workspace, deckFile, agents }
}

test('the Host entry registers only the scoped guidance hook/tool and no system-prompt context', async (t) => {
  const { listeners, promptContexts, tools } = await contextHost(t)
  assert.deepEqual(inject, ['webServer', 'agents', 'tools'], 'the plugin needs tools only for the Marp-scoped guidance loader')
  assert.deepEqual(listeners.map(([event]) => event), ['agent/pre-step', 'session/event'], 'only the scoped guidance listener may hook agent lifecycle')
  assert.equal(typeof listeners[0][1], 'function')
  assert.equal(tools.length, 1)
  assert.equal(tools[0].name, 'guidance_load')
  assert.deepEqual(promptContexts, [], 'the plugin must not add runtime or system prompt context')
})

test('session registration scopes manifest guidance to Marp chats; an unregistered DSH chat is untouched', async (t) => {
  const { endpoint, listeners, tools, workspace, deckFile } = await contextHost(t)
  const boxGuide = path.join(workspace, 'context')
  await fs.mkdir(boxGuide, { recursive: true })
  await fs.mkdir(path.join(workspace, 'tools'), { recursive: true })
  await fs.writeFile(path.join(workspace, 'AGENTS.md'), '# Policy\n\nAlways follow the repository policy.\n', 'utf8')
  await fs.writeFile(path.join(boxGuide, 'box.md'), '# Boxes\n\nUse the canonical box layout.\n', 'utf8')
  await fs.writeFile(path.join(workspace, 'tools', 'context.mjs'), [
    "import fs from 'node:fs'",
    "const args = process.argv.slice(2)",
    "const text = fs.readFileSync(args[0], 'utf8')",
    "const wanted = args.includes('--slides') ? args[args.indexOf('--slides') + 1].split(',').filter(Boolean).map(Number) : []",
    "console.log(`${args[0]}: ${text.split(/^---$/m).filter((part) => part.trim()).length} rendered slides`)",
    "for (const n of wanted) console.log(`\\n===== slide ${n} =====\\n${text.split(/^---$/m).map((part) => part.trim()).filter(Boolean)[n - 1] ?? ''}`)",
  ].join('\n'), 'utf8')
  await fs.writeFile(path.join(boxGuide, 'harness-manifest.json'), JSON.stringify({
    version: 1,
    guidanceRoots: ['AGENTS.md', 'context'],
    telemetry: { file: '.harness/guidance-metrics.jsonl' },
    target: {
      deckGlobs: ['lessons/**/*.md'],
      contextCommand: [process.execPath, 'tools/context.mjs', '{deck}', '--slides', '{slides}'],
      contextTimeoutMs: 5000,
      maxSlides: 4,
      maxTokens: 1200,
    },
    verification: { command: ['py', 'tools/check-deck.py', '{deck}', '--slides', '{slides}'] },
    core: { id: 'core', role: 'core', title: 'Core', always: true, sources: ['AGENTS.md'], triggers: [], maxTokens: 500 },
    recipes: [{ id: 'box-grids', role: 'recipe', title: 'Boxed grids', description: 'Boxes.', sources: ['context/box.md'], triggers: ['boxed', 'columns'], priority: 100, maxTokens: 100 }],
    onDemand: [],
    referenceOnly: [],
    deprecated: [],
  }, null, 2), 'utf8')

  const prompt = 'In lessons/algebra/demo/demo.md change slides 1 and 1 to boxed columns.'
  const message = { id: 'm1', role: 'user', content: [{ type: 'text', text: prompt }], source: { kind: 'user' } }
  const preStep = listeners.find(([event]) => event === 'agent/pre-step')[1]
  const enter = async () => ({ kind: 'enter', messages: [message] })
  const registeredAgent = { session: { id: 'session-one', header: { cwd: workspace }, deriveMessages: () => [] } }

  // Before registration the session is an ordinary DSH chat: untouched.
  const before = await preStep({ agent: registeredAgent, messages: [message], step: 1 }, enter)
  assert.equal(before.messages.length, 1)

  const register = await fetch(`${endpoint}/api/marp-preview/session-register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-one' }),
  })
  assert.equal(register.status, 200)
  assert.deepEqual(await register.json(), { ok: true, registered: true })
  const badRegister = await fetch(`${endpoint}/api/marp-preview/session-register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: '' }),
  })
  assert.equal(badRegister.status, 400)
  assert.equal((await fetch(`${endpoint}/api/marp-preview/session-register`)).status, 405)

  const after = await preStep({ agent: registeredAgent, messages: [message], step: 1 }, enter)
  assert.equal(after.messages.length, 2)
  const injected = after.messages[1]
  assert.equal(injected.source.kind, 'guidance-router')
  assert.equal(injected.source.form, 'instructions')
  assert.match(injected.content[0].text, /## 2\. Task recipe — Boxed grids/)
  assert.match(injected.content[0].text, /===== slide 1 =====/)
  const metrics = (await fs.readFile(path.join(workspace, '.harness', 'guidance-metrics.jsonl'), 'utf8')).trim().split(/\r?\n/).map((line) => JSON.parse(line))
  assert.equal(metrics.filter((event) => event.type === 'inject').length, 1)

  // The registered tool works for that chat and refuses an unregistered chat.
  const listed = await tools[0].execute({}, { agent: registeredAgent })
  assert.equal(listed.ok, true)
  assert.match(listed.text, /Available guidance entries:/)
  const refused = await tools[0].execute({ id: 'box-grids' }, { agent: { session: { id: 'session-other', header: { cwd: workspace } } } })
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'out_of_scope')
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

test('the warmup endpoint runs the readiness turn before the client exposes input and reports missing sessions', async (t) => {
  const { endpoint, agents } = await contextHost(t)
  const messages = []
  const events = []
  agents.set('session-one', {
    session: {
      get seq() { return events.length },
      snapshotEvents(fromSeq = 0) { return events.filter((event) => event.seq >= fromSeq) },
    },
    followup(message) {
      messages.push(message)
      events.push({ seq: events.length, type: 'user/message', data: message })
      events.push({ seq: events.length, type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
    },
    async whenIdle() { await Promise.resolve() },
  })
  const response = await fetch(`${endpoint}/api/marp-preview/session-warmup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-one' }),
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true, warmed: true })
  assert.equal(messages.length, 1)
  assert.equal(messages[0].source.kind, 'marp-live-warmup')
  assert.match(messages[0].content[0].text, /AGENTS\.md/)

  const missing = await fetch(`${endpoint}/api/marp-preview/session-warmup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'not-a-session' }),
  })
  assert.equal(missing.status, 404)
  assert.equal((await missing.json()).code, 'session_not_found')
  const invalid = await fetch(`${endpoint}/api/marp-preview/session-warmup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: '' }),
  })
  assert.equal(invalid.status, 400)
  assert.equal((await invalid.json()).code, 'invalid_session')
})

test('GET /guidance probes the selected home read-only and its hash changes with the guidance', async (t) => {
  const { endpoint, workspace } = await contextHost(t)
  await fs.mkdir(path.join(workspace, '.git'), { recursive: true })
  const guidanceFile = path.join(workspace, 'AGENTS.md')
  await fs.writeFile(guidanceFile, '# Rules\n\nRead the guidance.\n', 'utf8')
  const first = await (await fetch(`${endpoint}/api/marp-preview/guidance`)).json()
  assert.equal(first.ok, true)
  assert.equal(first.workspace.id, 'workspace-a')
  assert.equal(first.guidance.files.length, 1)
  assert.equal(first.guidance.files[0].relativePath, 'AGENTS.md')
  assert.ok(first.guidance.totalBytes > 0)
  assert.match(first.guidance.hash, /^[0-9a-f]{16}$/)

  await fs.writeFile(guidanceFile, '# Rules\n\nRead the updated guidance.\n', 'utf8')
  const second = await (await fetch(`${endpoint}/api/marp-preview/guidance`)).json()
  assert.notEqual(second.guidance.hash, first.guidance.hash)
  assert.ok(second.guidance.totalBytes > first.guidance.totalBytes)

  const noModify = await (await fetch(`${endpoint}/api/marp-preview/guidance`, { method: 'POST' })).json()
  assert.equal(noModify.code, 'method_not_allowed')
})

test('GET/POST /checks reports a repo-declared check and runs it against the named deck', async (t) => {
  const { endpoint, workspace, deckFile } = await contextHost(t)
  const before = await (await fetch(`${endpoint}/api/marp-preview/checks`)).json()
  assert.deepEqual(before, { ok: true, configured: false, label: '', checks: [] })

  await fs.mkdir(path.join(workspace, '.marp'), { recursive: true })
  await fs.writeFile(path.join(workspace, 'echo-check.mjs'), 'console.log(`checked:${process.argv[2]}`)\n', 'utf8')
  await fs.writeFile(path.join(workspace, '.marp', 'checks.json'), JSON.stringify({
    label: 'Context fixture checks',
    checks: [{ id: 'echo', label: 'Echo the deck', command: process.execPath, args: ['echo-check.mjs', '{deck}'] }],
  }), 'utf8')

  const manifest = await (await fetch(`${endpoint}/api/marp-preview/checks`)).json()
  assert.equal(manifest.ok, true)
  assert.equal(manifest.configured, true)
  assert.equal(manifest.label, 'Context fixture checks')
  assert.deepEqual(manifest.checks, [{ id: 'echo', label: 'Echo the deck' }])

  const run = await (await fetch(`${endpoint}/api/marp-preview/checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: deckFile }),
  })).json()
  assert.equal(run.ok, true)
  assert.equal(run.deck.relativePath, 'lessons/algebra/demo/demo.md')
  assert.equal(run.passed, true)
  assert.equal(run.results.length, 1)
  assert.match(run.results[0].stdout, /checked:/)
  assert.match(run.results[0].stdout, /demo\.md/)

  const deckOutside = await (await fetch(`${endpoint}/api/marp-preview/checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: path.join(os.tmpdir(), 'outside.md') }),
  })).json()
  assert.equal(deckOutside.ok, false)
})
