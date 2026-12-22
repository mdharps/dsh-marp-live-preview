import test from 'node:test'
import assert from 'node:assert/strict'
import { createAgentWarmup, WARMUP_PROMPT, WARMUP_SOURCE_KIND } from '../lib/agent-warmup.js'

function fakeAgent(outcome = 'completed') {
  const messages = []
  const events = []
  let idleResolve
  let idleGate = null
  const agent = {
    session: {
      get seq() { return events.length },
      snapshotEvents(fromSeq = 0) { return events.filter((event) => event.seq >= fromSeq) },
    },
    followup(message) {
      messages.push(message)
      events.push({ seq: events.length, type: 'user/message', data: message })
      events.push({
        seq: events.length,
        type: 'turn/end',
        data: {
          turn: 1,
          reason: outcome === 'completed'
            ? { kind: 'completed' }
            : outcome === 'blocked'
              ? { kind: 'blocked' }
              : { kind: 'error', error: { message: 'API key is invalid', code: 'AUTH' } },
        },
      })
      if (idleGate !== null) {
        const resolve = idleResolve
        idleGate.promise.then(() => resolve())
      }
    },
    async whenIdle() {
      if (idleGate !== null) await idleGate.promise
      else await Promise.resolve()
    },
    holdIdle() {
      idleGate = Promise.withResolvers()
      idleResolve = idleGate.resolve
      return idleGate
    },
  }
  return { agent, messages, events }
}

test('warm-up sends a non-user AGENTS.md readiness turn and resolves only after the agent is idle', async () => {
  const { agent, messages } = fakeAgent('completed')
  const idleGate = agent.holdIdle()
  const warm = createAgentWarmup({ getAgent: (id) => id === 'session-one' ? agent : undefined, newId: () => 'warmup-message' })
  let done = false
  const pending = warm('session-one').then((result) => { done = true; return result })
  await Promise.resolve()
  assert.equal(done, false, 'readiness must wait for the model turn/whenIdle')
  idleGate.resolve()
  assert.deepEqual(await pending, { ok: true, warmed: true })
  assert.equal(messages.length, 1)
  assert.equal(messages[0].id, 'warmup-message')
  assert.equal(messages[0].role, 'user')
  assert.equal(messages[0].source.kind, WARMUP_SOURCE_KIND)
  assert.notEqual(messages[0].source.kind, 'user', 'the readiness turn must never be a user-authored prompt')
  assert.match(messages[0].content[0].text, /AGENTS\.md/)
  assert.match(messages[0].content[0].text, /Before any user request/)
  assert.equal(messages[0].content[0].text, WARMUP_PROMPT)
})

test('missing session and failed model turn keep the composer gate closed with a clear result', async () => {
  const missing = createAgentWarmup({ getAgent: () => undefined })
  assert.deepEqual(await missing('missing'), { ok: false, code: 'session_not_found', message: 'That chat session is not ready yet.' })

  const error = fakeAgent('error')
  const warm = createAgentWarmup({ getAgent: () => error.agent })
  const failed = await warm('session-two')
  assert.equal(failed.ok, false)
  assert.equal(failed.code, 'warmup_failed')
  assert.match(failed.message, /API key is invalid/)

  const blocked = fakeAgent('blocked')
  const blockedResult = await createAgentWarmup({ getAgent: () => blocked.agent })('session-three')
  assert.equal(blockedResult.ok, false)
  assert.equal(blockedResult.code, 'warmup_failed')
  assert.match(blockedResult.message, /blocked/)
})
