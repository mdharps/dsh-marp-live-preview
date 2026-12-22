import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CHECKS_MANIFEST_PATH, loadChecksManifest, runDeckChecks } from '../lib/deck-checks.js'

const CHECK_SCRIPT = [
  'const [, , mode, ...rest] = process.argv',
  'console.log(`mode=${mode}`)',
  'console.log(`args=${rest.join("|")}`)',
  'if (mode === "fail") { console.error("bad thing"); process.exit(3) }',
  'if (mode === "sleep") { setTimeout(() => {}, 5000); console.log("awake") }',
].join('\n')

async function workspace(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'marp-checks-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  await fs.writeFile(path.join(root, 'echo-check.mjs'), CHECK_SCRIPT)
  return root
}

async function writeManifest(root, value) {
  await fs.mkdir(path.join(root, '.marp'), { recursive: true })
  await fs.writeFile(path.join(root, CHECKS_MANIFEST_PATH), JSON.stringify(value), 'utf8')
}

test('no checks manifest means no configured checks', async (t) => {
  const root = await workspace(t)
  assert.deepEqual(await loadChecksManifest(root), { label: '', checks: [] })
  const outcome = await runDeckChecks(root, path.join(root, 'deck.md'))
  assert.deepEqual(outcome, { label: '', passed: true, results: [] })
})

test('the checks manifest validates JSON, ids, args and timeouts', async (t) => {
  const root = await workspace(t)
  await fs.mkdir(path.join(root, '.marp'), { recursive: true })
  await fs.writeFile(path.join(root, CHECKS_MANIFEST_PATH), '{', 'utf8')
  await assert.rejects(loadChecksManifest(root), (error) => error.code === 'invalid_checks' && error.status === 422)
  await writeManifest(root, { checks: [{ label: 'No id' }] })
  await assert.rejects(loadChecksManifest(root), /needs an id/)
  await writeManifest(root, { checks: [{ id: 'one', command: 'x' }, { id: 'one', command: 'x' }] })
  await assert.rejects(loadChecksManifest(root), /repeated/)
  await writeManifest(root, { checks: [{ id: 'one', command: 'x', args: [1] }] })
  await assert.rejects(loadChecksManifest(root), /non-string args/)
  await writeManifest(root, { checks: [{ id: 'one', command: 'x', timeoutMs: 0 }] })
  await assert.rejects(loadChecksManifest(root), /invalid timeoutMs/)
})

test('checks run without a shell, receive the deck and workspace placeholders, and report pass/fail output', async (t) => {
  const root = await workspace(t)
  const deck = path.join(root, 'lessons', 'unit', 'deck.md')
  await writeManifest(root, {
    label: 'Fixture checks',
    checks: [
      { id: 'pass', label: 'A passing check', command: process.execPath, args: ['echo-check.mjs', 'pass', '{deck}', '{workspace}'] },
      { id: 'fail', label: 'A failing check', command: process.execPath, args: ['echo-check.mjs', 'fail'] },
    ],
  })
  const manifest = await loadChecksManifest(root)
  assert.equal(manifest.label, 'Fixture checks')
  assert.equal(manifest.checks[0].label, 'A passing check')
  assert.equal(manifest.checks[1].label, 'A failing check')

  const outcome = await runDeckChecks(root, deck)
  assert.equal(outcome.label, 'Fixture checks')
  assert.equal(outcome.passed, false)
  assert.equal(outcome.results.length, 2)
  assert.equal(outcome.results[0].ok, true)
  assert.equal(outcome.results[0].exitCode, 0)
  assert.match(outcome.results[0].stdout, /mode=pass/)
  assert.match(outcome.results[0].stdout, new RegExp(`args=${deck.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\|`))
  assert.equal(outcome.results[1].ok, false)
  assert.equal(outcome.results[1].exitCode, 3)
  assert.match(outcome.results[1].stderr, /bad thing/)
})

test('a check that exceeds its timeout is killed and marked as failed', async (t) => {
  const root = await workspace(t)
  await writeManifest(root, {
    checks: [{ id: 'slow', label: 'Slow check', command: process.execPath, args: ['echo-check.mjs', 'sleep'], timeoutMs: 80 }],
  })
  const outcome = await runDeckChecks(root, path.join(root, 'deck.md'))
  assert.equal(outcome.passed, false)
  assert.equal(outcome.results[0].ok, false)
  assert.equal(outcome.results[0].timedOut, true)
  assert.match(outcome.results[0].error, /Timed out/)
})

test('a missing command is reported as a failed check instead of hanging the panel', async (t) => {
  const root = await workspace(t)
  await writeManifest(root, {
    checks: [{ id: 'missing', command: 'definitely-not-a-real-command-marp', args: [] }],
  })
  const outcome = await runDeckChecks(root, path.join(root, 'deck.md'))
  assert.equal(outcome.passed, false)
  assert.equal(outcome.results[0].ok, false)
  assert.match(outcome.results[0].error, /ENOENT|not recognized|not found/i)
})
