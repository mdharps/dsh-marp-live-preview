import test from 'node:test'
import assert from 'node:assert/strict'
import { en, zh } from '../src/locales.js'

test('the seeded English New deck prompt starts by requiring all AGENTS.md guidance to be read and followed', () => {
  const prompt = en.newDeckDraftPrompt
  assert.ok(prompt.startsWith('Read AGENTS.md and all the guidance files it points to before doing anything else, and be careful to follow all of that guidance.'), 'the very first instruction is mandatory guidance review')
  assert.match(prompt, /Then create what I ask for as soon as possible\./)
  assert.match(prompt, /If it is a slide deck, choose a sensible title and location and make the \.md file and complete deck from the project starter without waiting for further confirmation\./)
  assert.match(prompt, /If it is a worksheet, you may make the worksheet PDF directly \(PDFs are allowed\)/)
  assert.match(prompt, /do not paste source code in the chat/)
  assert.match(prompt, /PDF preview beside this coding window/)
  assert.ok(prompt.endsWith('What I have in mind:'), 'the editable intent suffix stays at the end')
  assert.doesNotMatch(prompt, /^I want to create/)
})

test('the seeded Chinese New deck prompt begins with the same mandatory AGENTS.md instruction and allows PDF worksheets', () => {
  const prompt = zh.newDeckDraftPrompt
  assert.ok(prompt.startsWith('在做任何其他事情之前，先阅读 AGENTS.md 以及它指向的所有指导文件，并务必仔细遵循全部指导。'))
  assert.match(prompt, /然后尽快创建我要求的内容。/)
  assert.match(prompt, /立即用项目起始模板创建 \.md 文件和完整演示/)
  assert.match(prompt, /如果是工作表，你可以直接创建 PDF（允许使用 PDF）/)
  assert.match(prompt, /不要在聊天中粘贴源代码/)
  assert.ok(prompt.endsWith('我的想法是：'))
})

test('New deck UI copy explains automatic .md opening, worksheet PDF preview and no file creation on open', () => {
  assert.match(en.newDeckAgentSubtitle, /AGENTS\.md and all linked guidance first/)
  assert.match(en.newDeckAgentSubtitle, /new \.md deck opens automatically/)
  assert.match(en.newDeckAgentSubtitle, /worksheet appears as a PDF preview beside the coding chat/)
  assert.match(en.newDeckAgentSubtitle, /Opening this window creates no file\./)
  assert.match(en.worksheetPreviewHint, /PDF only · no source code/)
  assert.match(zh.newDeckAgentSubtitle, /先阅读 AGENTS\.md 及其指向的全部指导/)
  assert.match(zh.newDeckAgentSubtitle, /新的 \.md 演示文稿会自动打开/)
  assert.match(zh.newDeckAgentSubtitle, /工作表会在编码聊天旁显示 PDF 预览/)
  assert.match(zh.worksheetPreviewHint, /仅显示 PDF · 不显示源代码/)
})
