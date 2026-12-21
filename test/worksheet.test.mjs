import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createMarpPreviewHandler } from '../lib/api.js'
import { createDeckService } from '../lib/deck-service.js'

const PDF_V1 = '%PDF-1.4\n% worksheet probe version one\n%%EOF\n'
const PDF_V2 = '%PDF-1.4\n% worksheet probe version two with updated content\n%%EOF\n'

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-marp-worksheet-'))
  const workspace = path.join(root, 'workspace')
  const lesson = path.join(workspace, 'lessons', 'maths', 'worksheet')
  await fs.mkdir(lesson, { recursive: true })
  await fs.writeFile(path.join(lesson, 'worksheet.md'), '# Source notes\n\nNot a Marp deck.\n', 'utf8')
  const pdfPath = path.join(lesson, 'worksheet.pdf')
  await fs.writeFile(pdfPath, PDF_V1, 'utf8')
  await fs.writeFile(path.join(lesson, 'worksheet.tex'), '\\documentclass{article}\\begin{document}Source\end{document}\n', 'utf8')
  await fs.writeFile(path.join(root, 'outside.pdf'), PDF_V1, 'utf8')
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const workspaces = [{ id: 'workspace-a', title: 'Maths workspace', path: workspace }]
  const decks = createDeckService({ getWorkspaces: () => workspaces })
  return { root, workspace, lesson, pdfPath, workspaces, decks }
}

test('listFiles exposes PDF worksheet metadata while keeping source and other files non-deck', async (t) => {
  const { decks, pdfPath } = await fixture(t)
  const before = await fs.stat(pdfPath)
  const listing = await decks.listFiles()
  assert.equal(listing.truncated, false)
  assert.equal(listing.workspace.id, 'workspace-a')
  const pdf = listing.entries.find((entry) => entry.path === path.join(listing.workspace.path, 'lessons', 'maths', 'worksheet', 'worksheet.pdf'))
  assert.ok(pdf, 'worksheet PDF is listed for live detection')
  assert.equal(pdf.kind, 'file')
  assert.equal(pdf.pdf, true)
  assert.equal(pdf.markdown, false)
  assert.equal(pdf.relativePath, 'lessons/maths/worksheet/worksheet.pdf')
  assert.equal(pdf.size, before.size)
  assert.equal(pdf.mtimeMs, before.mtimeMs)
  const source = listing.entries.find((entry) => entry.name === 'worksheet.md')
  assert.equal(source.markdown, true)
  assert.equal(source.pdf, false)
  const tex = listing.entries.find((entry) => entry.name === 'worksheet.tex')
  assert.equal(tex.pdf, false)

  await fs.writeFile(pdfPath, PDF_V2, 'utf8')
  const after = await fs.stat(pdfPath)
  const updated = (await decks.listFiles()).entries.find((entry) => entry.name === 'worksheet.pdf')
  assert.equal(updated.size, after.size)
  assert.equal(updated.mtimeMs, after.mtimeMs)
  assert.ok(updated.size !== pdf.size || updated.mtimeMs !== pdf.mtimeMs, 'a rewritten PDF changes the version metadata used to refresh its preview')
})

test('readPdf serves only PDF files inside registered workspaces', async (t) => {
  const { decks, pdfPath, root, lesson } = await fixture(t)
  const pdf = await decks.readPdf(pdfPath)
  assert.equal(pdf.contentType, 'application/pdf')
  assert.equal(pdf.name, 'worksheet.pdf')
  assert.equal(pdf.relativePath, 'lessons/maths/worksheet/worksheet.pdf')
  assert.equal(pdf.buffer.toString('utf8'), PDF_V1)
  assert.equal(pdf.size, Buffer.byteLength(PDF_V1))
  assert.equal(pdf.mtimeMs, (await fs.stat(pdfPath)).mtimeMs)

  await fs.writeFile(path.join(lesson, 'updated.pdf'), PDF_V2, 'utf8')
  assert.equal((await decks.readPdf(path.join(lesson, 'updated.pdf'))).buffer.toString('utf8'), PDF_V2)

  await assert.rejects(() => decks.readPdf(path.join(root, 'outside.pdf')), (error) => error.code === 'outside_workspace' && error.status === 403)
  await assert.rejects(() => decks.readPdf(path.join(lesson, 'worksheet.md')), (error) => error.code === 'not_pdf' && error.status === 415)
  await assert.rejects(() => decks.readPdf(path.join(lesson, 'worksheet.tex')), (error) => error.code === 'not_pdf' && error.status === 415)
  await assert.rejects(() => decks.readPdf(path.join(lesson, 'missing.pdf')), (error) => error.code === 'pdf_not_found' && error.status === 404)
  await assert.rejects(() => decks.readPdf(''), (error) => error.code === 'invalid_path' && error.status === 400)
  await assert.rejects(() => decks.readPdf(path.join(lesson, 'worksheet.pdf') + '\0.txt'), (error) => error.code === 'invalid_path' && error.status === 400)
})

test('GET and HEAD /pdf return inline PDF bytes and reject other methods', async (t) => {
  const { workspace, pdfPath, root, workspaces } = await fixture(t)
  const handler = createMarpPreviewHandler({ getWorkspaces: () => workspaces })
  const server = http.createServer((request, response) => { void handler(request, response) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    handler.dispose()
    await new Promise((resolve) => server.close(resolve))
  })
  const base = `http://127.0.0.1:${server.address().port}/api/marp-preview/pdf`
  const url = (target) => `${base}?path=${encodeURIComponent(target)}`
  const get = await fetch(url(pdfPath))
  assert.equal(get.status, 200)
  assert.match(get.headers.get('content-type'), /^application\/pdf\b/)
  assert.equal(get.headers.get('cache-control'), 'no-cache')
  assert.equal(get.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(await get.text(), PDF_V1)

  const head = await fetch(url(pdfPath), { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(PDF_V1)))
  assert.equal(await head.text(), '')

  const outside = await fetch(url(path.join(root, 'outside.pdf')))
  assert.equal(outside.status, 403)
  assert.equal((await outside.json()).code, 'outside_workspace')
  const nonPdf = await fetch(url(path.join(workspace, 'lessons', 'maths', 'worksheet', 'worksheet.md')))
  assert.equal(nonPdf.status, 415)
  assert.equal((await nonPdf.json()).code, 'not_pdf')
  const missing = await fetch(`${base}?path=`)
  assert.equal(missing.status, 400)
  assert.equal((await missing.json()).code, 'invalid_path')
  const wrongMethod = await fetch(url(pdfPath), { method: 'POST' })
  assert.equal(wrongMethod.status, 405)
  assert.equal((await wrongMethod.json()).code, 'method_not_allowed')
})
