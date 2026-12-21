import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createDeckService } from '../lib/deck-service.js'
import { createMarpPreviewHandler } from '../lib/api.js'

const initial = (label) => `---\nmarp: true\n---\n\n# ${label}\n\nOne\n\n---\n\n# Two\n`

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-watch-'))
  const workspace = path.join(dir, 'workspace')
  await fs.mkdir(workspace)
  const file = path.join(workspace, 'deck.md')
  await fs.writeFile(file, initial('Original'), 'utf8')
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  return { dir, workspace, file, service: createDeckService({ getWorkspaces: () => [{ id: 'w', path: workspace }] }) }
}

function eventually(check, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const tryCheck = async () => {
      try {
        const result = await check()
        if (result) resolve(result)
        else if (Date.now() - start > timeout) reject(new Error('timed out waiting for condition'))
        else setTimeout(tryCheck, 35)
      } catch (error) {
        if (Date.now() - start > timeout) reject(error)
        else setTimeout(tryCheck, 35)
      }
    }
    void tryCheck()
  })
}

test('watchDeck emits the current revision and emits a fresh revision after direct writes', async (t) => {
  const { service, file } = await fixture(t)
  const updates = []
  const controller = new AbortController()
  const close = await service.watchDeck(file, {
    signal: controller.signal,
    onUpdate: (update) => updates.push(update),
  })
  assert.equal(updates.length, 1)
  const openingRevision = updates[0].revision
  assert.equal(openingRevision.length, 64)
  await fs.writeFile(file, initial('First disk edit'), 'utf8')
  await eventually(() => updates.length >= 2)
  const firstEdit = updates.at(-1).revision
  assert.notEqual(firstEdit, openingRevision)
  await fs.writeFile(file, initial('Second disk edit'), 'utf8')
  await eventually(() => updates.length >= 3)
  assert.notEqual(updates.at(-1).revision, firstEdit)
  close()
  const countAfterClose = updates.length
  await fs.writeFile(file, initial('After watcher closed'), 'utf8')
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(updates.length, countAfterClose)
})

test('watchDeck stays live across an atomic rename replacement', async (t) => {
  const { service, file, workspace } = await fixture(t)
  const updates = []
  const close = await service.watchDeck(file, {
    onUpdate: (update) => updates.push(update.revision),
  })
  const temp = path.join(workspace, '.replacement.tmp')
  await fs.writeFile(temp, initial('Atomic one'), 'utf8')
  await fs.rename(temp, file)
  await eventually(() => updates.length >= 2)
  await fs.writeFile(temp, initial('Atomic two'), 'utf8')
  await fs.rename(temp, file)
  await eventually(() => updates.length >= 3)
  close()
})

test('watchDeck sends one unchanged revision only when the write is a no-op', async (t) => {
  const { service, file } = await fixture(t)
  const updates = []
  const close = await service.watchDeck(file, { onUpdate: (update) => updates.push(update) })
  assert.equal(updates.length, 1)
  const opened = await service.readDeck(file)
  const result = await service.saveDeck({
    path: file,
    content: opened.content,
    expectedRevision: opened.revision,
  })
  assert.equal(result.unchanged, true)
  assert.equal(result.revision, opened.revision)
  await new Promise((resolve) => setTimeout(resolve, 350))
  assert.equal(updates.length, 1)
  close()
})

test('SSE /watch emits revision events for a deck and closes them cleanly', async (t) => {
  const { file, workspace } = await fixture(t)
  const handler = createMarpPreviewHandler({ getWorkspaces: () => [{ id: 'w', path: workspace }] })
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    return new Promise((resolve) => server.close(resolve))
  })
  const endpoint = `http://127.0.0.1:${server.address().port}/api/marp-preview`
  const result = await new Promise((resolve, reject) => {
    let text = ''
    let changed = false
    const deadline = setTimeout(() => { request.destroy(); reject(new Error('watch stream timed out')) }, 4000)
    const request = http.get(`${endpoint}/watch?path=${encodeURIComponent(file)}`, (response) => {
      try {
        assert.equal(response.statusCode, 200)
        assert.match(response.headers['content-type'], /^text\/event-stream/)
      } catch (error) {
        clearTimeout(deadline)
        request.destroy()
        reject(error)
        return
      }
      response.setEncoding('utf8')
      response.on('data', (chunk) => {
        text += chunk
        if (!changed && text.includes('event: revision')) {
          changed = true
          void fs.writeFile(file, initial('From SSE'), 'utf8')
        }
        if ((text.match(/event: revision/g) ?? []).length >= 2) {
          clearTimeout(deadline)
          request.destroy()
          resolve({ text, changed })
        }
      })
      response.on('error', reject)
    })
    request.on('error', reject)
  })
  assert.equal(result.changed, true)
  assert.match(result.text, /event: revision\ndata: \{[^}]+\}/)
})
