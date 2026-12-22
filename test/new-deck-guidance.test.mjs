import test from 'node:test'
import assert from 'node:assert/strict'
import { en, zh } from '../src/locales.js'

test('the plugin ships no seeded New deck instruction prompt in English or Chinese; the standard DSH composer and AGENTS.md own the guidance', () => {
  assert.equal(Object.hasOwn(en, 'newDeckDraftPrompt'), false)
  assert.equal(Object.hasOwn(zh, 'newDeckDraftPrompt'), false)
  const oldPrompt = /^(Read AGENTS\.md and all the guidance files|在做任何其他事情之前，先阅读 AGENTS\.md)/
  for (const dictionary of [en, zh]) {
    assert.equal(Object.values(dictionary).some((value) => typeof value === 'string' && oldPrompt.test(value)), false)
  }
})

test('New deck UI copy explains automatic .md opening, worksheet PDF preview and no file creation on open', () => {
  assert.match(en.newDeckAgentSubtitle, /works from your AGENTS\.md guidance/)
  assert.match(en.newDeckAgentSubtitle, /Describe a few slides/)
  assert.match(en.newDeckAgentSubtitle, /new \.md deck opens automatically/)
  assert.match(en.newDeckAgentSubtitle, /worksheet appears as a PDF preview beside the coding chat/)
  assert.match(en.newDeckAgentSubtitle, /Opening this window creates no file\./)
  assert.match(en.worksheetPreviewHint, /PDF only · no source code/)
  assert.match(zh.newDeckAgentSubtitle, /依据 AGENTS\.md 指导/)
  assert.match(zh.newDeckAgentSubtitle, /新的 \.md 演示文稿会自动打开/)
  assert.match(zh.newDeckAgentSubtitle, /工作表会在编码聊天旁显示 PDF 预览/)
  assert.match(zh.worksheetPreviewHint, /仅显示 PDF · 不显示源代码/)
})
