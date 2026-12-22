import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { findProjectRoot, probeGuidance } from '../lib/guidance-probe.js'

async function tempTree(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'marp-guidance-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  return root
}

test('guidance probe reads the root-to-workspace chain in DSH order, with local overlays and trimmed duplicates collapsed', async (t) => {
  const root = await tempTree(t)
  const repo = path.join(root, 'repo')
  const unit = path.join(repo, 'decks', 'unit')
  await fs.mkdir(path.join(repo, '.git'), { recursive: true })
  await fs.mkdir(unit, { recursive: true })
  await fs.writeFile(path.join(repo, 'AGENTS.md'), 'root rules\n')
  await fs.writeFile(path.join(repo, 'CLAUDE.md'), '  root rules  \n', 'utf8')
  await fs.writeFile(path.join(repo, 'AGENTS.local.md'), 'local rules\n')
  await fs.writeFile(path.join(unit, 'AGENTS.md'), 'unit rules\n')

  const probe = await probeGuidance(unit)
  assert.equal(probe.projectRoot, repo)
  assert.deepEqual(probe.files.map((file) => file.relativePath), [
    'AGENTS.md',
    'AGENTS.local.md',
    'decks/unit/AGENTS.md',
  ])
  assert.equal(probe.files[2].name, 'AGENTS.md')
  assert.equal(probe.totalBytes, probe.files.reduce((total, file) => total + file.bytes, 0))
  assert.match(probe.hash, /^[0-9a-f]{16}$/)
})

test('guidance probe hash and byte count change with the guidance; a workspace without its own .git uses the enclosing project root', async (t) => {
  const root = await tempTree(t)
  const repo = path.join(root, 'plain-repo')
  const workspace = path.join(repo, 'plain-workspace')
  await fs.mkdir(path.join(repo, '.git'), { recursive: true })
  await fs.mkdir(workspace, { recursive: true })
  assert.equal(await findProjectRoot(workspace), repo)
  const before = await probeGuidance(workspace)
  assert.deepEqual(before.files, [])
  assert.equal(before.totalBytes, 0)

  await fs.writeFile(path.join(workspace, 'AGENTS.md'), 'first version\n')
  const first = await probeGuidance(workspace)
  assert.equal(first.files[0].relativePath, 'plain-workspace/AGENTS.md')
  assert.equal(first.totalBytes, 'first version\n'.length)
  assert.notEqual(first.hash, before.hash)

  await fs.writeFile(path.join(workspace, 'AGENTS.md'), 'a much longer second version\n')
  const second = await probeGuidance(workspace)
  assert.notEqual(second.hash, first.hash)
  assert.equal(second.totalBytes, 'a much longer second version\n'.length)
  assert.equal(second.files.length, 1)
})

test('guidance probe ignores directories, files over the source cap and a missing workspace without throwing', async (t) => {
  const root = await tempTree(t)
  await fs.mkdir(path.join(root, '.git'), { recursive: true })
  const workspace = path.join(root, 'workspace')
  await fs.mkdir(path.join(workspace, 'AGENTS.md'), { recursive: true })
  await fs.writeFile(path.join(workspace, 'CLAUDE.md'), 'x'.repeat(1024 * 1024 + 1))
  assert.deepEqual((await probeGuidance(workspace)).files, [])
  const missing = await probeGuidance(path.join(root, 'not-here'))
  assert.deepEqual(missing.files, [])
  assert.equal(missing.totalBytes, 0)
})
