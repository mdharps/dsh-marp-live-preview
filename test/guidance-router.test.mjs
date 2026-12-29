import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { GuidanceEngine } from '../lib/guidance/engine.js'
import { GuidanceCache, loadGuidanceModel } from '../lib/guidance/manifest.js'
import { evaluateSelectionFixtures, selectRecipe } from '../lib/guidance/select.js'
import { parseSlideReferences, resolveTarget } from '../lib/guidance/target.js'
import { createGuidanceDelivery } from '../lib/guidance-delivery.js'
import { baseManifest, makeWorkspace, userMessage, writeFakeContext, writeManifest } from './guidance-fixtures.mjs'

const alphaGuide = 'Alpha guidance: use the alpha layout and its alpha labels.\n\nMore alpha detail follows here.\n'
const betaGuide = 'Beta guidance: use the beta workflow.\n'
const defaultGuide = 'Default slide edit: pick a layout and tidy the markup.\n'

async function fixtureWorkspace(t) {
  const root = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n\nAlways follow the repository policy.\n',
    'context/alpha.md': alphaGuide,
    'context/beta.md': betaGuide,
    'context/default.md': defaultGuide,
    'lessons/a/one.md': '# One\n\n---\n\n# One B\n',
  })
  await writeFakeContext(root)
  await writeManifest(root, baseManifest({
    recipes: [
      { id: 'alpha', role: 'recipe', title: 'Alpha layout', description: 'Alpha task guidance.', sources: ['context/alpha.md'], triggers: ['alpha', 'box', 'boxes', { class: 'alpha-box' }], exclude: ['worksheet'], priority: 20, maxTokens: 100 },
      { id: 'beta', role: 'recipe', title: 'Beta workflow', description: 'Beta task guidance.', sources: ['context/beta.md'], triggers: ['beta', 'svg'], priority: 10, maxTokens: 100 },
      { id: 'slide-edit', role: 'recipe', title: 'Default slide edit', description: 'Fallback slide edit.', sources: ['context/default.md'], triggers: ['slide', 'edit'], default: true, priority: 0, maxTokens: 100 },
    ],
    onDemand: [
      { id: 'extra-reference', role: 'onDemand', title: 'Extra reference', description: 'Explicit-only reference.', sources: ['context/alpha.md'], triggers: ['extra reference'], maxTokens: 100 },
    ],
    referenceOnly: [
      { id: 'long-reference', role: 'referenceOnly', title: 'Long reference', description: 'Reference only.', sources: ['context/beta.md'], triggers: [], maxTokens: 100 },
    ],
    deprecated: [
      { id: 'old-template', role: 'deprecated', title: 'Old template', description: 'Old.', deprecationReason: 'Replaced by alpha.', sources: ['context/default.md'], triggers: [], maxTokens: 100 },
    ],
  }))
  return { root }
}

test('engine selects one recipe and injects core, recipe and current target markup in order', async (t) => {
  const root = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n\nAlways follow the repository policy.\n',
    'context/box.md': '# Boxes\n\nUse the canonical box layout.\n',
    'context/default.md': defaultGuide,
    'context/on-demand.md': '# Deeper reference\n\nMore detail for the on-demand lookup.\n',
    'lessons/a/deck.md': '# First\n\n---\n\n# Second\n\n---\n\n# Third\n',
  })
  await writeFakeContext(root)
  await writeManifest(root, baseManifest({
    recipes: [
      { id: 'box-grids', role: 'recipe', title: 'Boxed grids', description: 'Boxes.', sources: ['context/box.md'], triggers: ['boxed', 'columns', { class: 'box-grid' }], priority: 100, maxTokens: 100 },
      { id: 'slide-edit', role: 'recipe', title: 'Default slide edit', description: 'Fallback.', sources: ['context/default.md'], triggers: ['slide', 'edit'], default: true, maxTokens: 100 },
    ],
    onDemand: [{ id: 'deeper', role: 'onDemand', title: 'Deeper', description: 'Deep.', sources: ['context/on-demand.md'], triggers: ['deeper'], maxTokens: 100 }],
  }))
  const prompt = 'In lessons/a/deck.md change slides 1 and 2 to boxed columns with labels.'
  const result = await new GuidanceEngine().prepare({ workspaceRoot: root, promptText: prompt })
  assert.equal(result.available, true)
  assert.equal(result.selection.recipeId, 'box-grids')
  assert.equal(result.target.deck, 'lessons/a/deck.md')
  assert.deepEqual(result.target.slideNumbers, [1, 2])
  assert.match(result.targetDetails.context, /===== slide 1 =====/)
  assert.match(result.targetDetails.context, /===== slide 2 =====/)
  assert.doesNotMatch(result.targetDetails.context, /===== slide 3 =====/)
  const coreAt = result.packetText.indexOf('## 1. Repository policy')
  const recipeAt = result.packetText.indexOf('## 2. Task recipe')
  const targetAt = result.packetText.indexOf('## 3. Current target')
  assert.ok(coreAt >= 0 && recipeAt > coreAt && targetAt > recipeAt)
  assert.match(result.packetText, /Precedence: direct user instruction > current repository policy > task recipe > examples\./)
  assert.match(result.packetText, /Use this block as the current markup for the requested slides/)
  assert.ok(result.tokens.total < 8000)
  assert.ok(result.timings.selectionMs >= 0 && result.timings.targetMs >= 0 && result.timings.packetMs >= 0)
})

test('trigger scoring uses keywords, classes, paths, weighted intent, excludes and default fallback', async (t) => {
  const { root } = await fixtureWorkspace(t)
  const model = await loadGuidanceModel(root)
  assert.equal(selectRecipe(model, { promptText: 'make this alpha please' }).recipeId, 'alpha')
  assert.equal(selectRecipe(model, { promptText: 'change this slide', classes: ['alpha-box'] }).recipeId, 'alpha')
  assert.equal(selectRecipe(model, { promptText: 'edit the slide with a box worksheet' }).recipeId, 'slide-edit')
  assert.equal(selectRecipe(model, { promptText: 'edit a beta diagram', paths: ['assets/diagram.svg'], fileTypes: ['.svg'] }).recipeId, 'beta')
  assert.equal(selectRecipe(model, { promptText: 'extra reference' }).recipeId, null)

  const weightedRoot = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n',
    'context/box.md': 'Box guidance.\n',
    'context/guide.md': 'Guidance authoring rules.\n',
    'context/default.md': defaultGuide,
  })
  await writeManifest(weightedRoot, baseManifest({
    recipes: [
      { id: 'box-grids', role: 'recipe', title: 'Boxes', description: 'Boxes.', sources: ['context/box.md'], triggers: ['boxed', 'grids', { class: 'box-grid' }], priority: 100, maxTokens: 100 },
      { id: 'guidance-authoring', role: 'recipe', title: 'Guidance changes', description: 'Authoring.', sources: ['context/guide.md'], triggers: [{ phrase: 'guidance', weight: 40 }], exclude: ['what is', "what's", 'explain'], priority: 120, maxTokens: 100 },
      { id: 'slide-edit', role: 'recipe', title: 'Default edit', description: 'Default.', sources: ['context/default.md'], triggers: ['slide', 'edit'], default: true, maxTokens: 100 },
    ],
  }))
  const weighted = await loadGuidanceModel(weightedRoot)
  assert.equal(selectRecipe(weighted, { promptText: 'Change the guidance for boxed grids to use four columns.' }).recipeId, 'guidance-authoring')
  assert.equal(selectRecipe(weighted, { promptText: 'Change the guidance on this point.', classes: ['box-grid'] }).recipeId, 'guidance-authoring')
  assert.equal(selectRecipe(weighted, { promptText: "What's the guidance on boxed grids?" }).recipeId, 'box-grids')
})

test('attached-file names drive selection and can resolve a deck; guidance markdown is never a target deck', async (t) => {
  const root = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n',
    'context/svg.md': 'Attached SVG guidance.\n',
    'context/default.md': defaultGuide,
    'lessons/a/older.md': '# Older\n\n---\n\n# Older 2\n',
    'lessons/a/newer.md': '# Newer\n\n---\n\n# Newer 2\n',
    'lessons/a/newest.md': '# Newest\n\n---\n\n# Newest 2\n',
  })
  await writeFakeContext(root)
  await writeManifest(root, baseManifest({
    recipes: [
      { id: 'attached-svg', role: 'recipe', title: 'Attached SVG', description: 'SVG attachment.', sources: ['context/svg.md'], triggers: [{ attached: '*.svg' }, { extension: '.svg' }], priority: 30, maxTokens: 100 },
      { id: 'slide-edit', role: 'recipe', title: 'Default edit', description: 'Fallback.', sources: ['context/default.md'], triggers: ['edit', 'slide'], default: true, maxTokens: 100 },
    ],
  }))
  const manifest = (await loadGuidanceModel(root)).manifest
  const now = Date.now() / 1000
  await fs.utimes(path.join(root, 'lessons/a/older.md'), new Date((now - 300) * 1000), new Date((now - 300) * 1000))
  await fs.utimes(path.join(root, 'lessons/a/newer.md'), new Date((now - 200) * 1000), new Date((now - 200) * 1000))
  await fs.utimes(path.join(root, 'lessons/a/newest.md'), new Date((now - 100) * 1000), new Date((now - 100) * 1000))
  const attachedDeck = await resolveTarget({ root, manifest, promptText: 'Edit the attached deck.', attachedPaths: ['newer.md'] })
  assert.equal(attachedDeck.target?.deck, 'lessons/a/newer.md')
  assert.equal(attachedDeck.target?.resolvedBy, 'attached')
  const attachedSignal = await resolveTarget({ root, manifest, promptText: 'Please handle the attached diagram.', attachedPaths: ['figure.svg'] })
  assert.ok(attachedSignal.paths.includes('figure.svg'))
  assert.ok(attachedSignal.attached.includes('figure.svg'))
  const selected = await new GuidanceEngine().prepare({ workspaceRoot: root, promptText: 'Please handle the attached diagram.', attachedPaths: ['figure.svg'] })
  assert.equal(selected.selection.recipeId, 'attached-svg')
  assert.match(selected.packetText, /Attached SVG guidance\./)
  const guideOnly = await resolveTarget({ root, manifest, promptText: 'Open context/svg.md and show me the rule.' })
  assert.equal(guideOnly.target, null)
  const newDeck = await resolveTarget({ root, manifest, promptText: 'Create a new deck with slides 1 and 2 on fractions.' })
  assert.equal(newDeck.target, null, 'new-deck intent must not reuse an existing deck')
})

test('rendered slide references handle lists and ranges; content cache invalidates on same-size edits and metadata-only recipes work', async (t) => {
  assert.deepEqual(parseSlideReferences('Change slides 5 and 6.'), [5, 6])
  assert.deepEqual(parseSlideReferences('slides 5, 6 and 8'), [5, 6, 8])
  assert.deepEqual(parseSlideReferences('slides 5–7 and slide 10'), [5, 6, 7, 10])
  assert.deepEqual(parseSlideReferences('slide 4 has 3 columns'), [4])

  const { root } = await fixtureWorkspace(t)
  const cache = new GuidanceCache()
  const engine = new GuidanceEngine({ cache })
  const first = await loadGuidanceModel(root, { cache })
  const second = await loadGuidanceModel(root, { cache })
  assert.equal(first.revision, second.revision)
  assert.equal(cache.hits, 1)

  const before = await engine.prepare({ workspaceRoot: root, promptText: 'please make alpha' })
  assert.match(before.packetText, /Alpha guidance: use the alpha layout/)
  const alphaPath = path.join(root, 'context', 'alpha.md')
  const replacement = alphaGuide.replace('Alpha guidance: use the alpha layout and its alpha labels.', 'Alpha guidance: use the ALPHA layout and its ALPHA labels.')
  assert.equal(replacement.length, alphaGuide.length)
  const oldTime = new Date('2026-01-01T00:00:00Z')
  await fs.utimes(alphaPath, oldTime, oldTime)
  await fs.writeFile(alphaPath, replacement, 'utf8')
  await fs.utimes(alphaPath, oldTime, oldTime)
  const after = await engine.prepare({ workspaceRoot: root, promptText: 'please make alpha' })
  assert.notEqual(after.revision, before.revision)
  assert.match(after.packetText, /use the ALPHA layout/)
  assert.ok(!after.packetText.includes('use the alpha layout and its alpha labels'))

  await fs.writeFile(path.join(root, 'context', 'gamma.md'), 'Gamma guidance: the new recipe payload.\n', 'utf8')
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'context', 'harness-manifest.json'), 'utf8'))
  manifest.recipes.push({ id: 'gamma', role: 'recipe', title: 'Gamma task', description: 'New recipe added by metadata only.', sources: ['context/gamma.md'], triggers: ['gamma', 'newly-added'], priority: 30, maxTokens: 100 })
  await writeManifest(root, manifest)
  const selected = await engine.prepare({ workspaceRoot: root, promptText: 'do the newly-added gamma task' })
  assert.equal(selected.selection.recipeId, 'gamma')
  assert.match(selected.packetText, /Gamma guidance: the new recipe payload\./)
})

test('on-demand loader lists, sections, refuses deprecated, and runtime budgets truncate explicitly', async (t) => {
  const { root } = await fixtureWorkspace(t)
  const engine = new GuidanceEngine()
  const listed = await engine.loadById({ workspaceRoot: root })
  assert.equal(listed.ok, true)
  assert.ok(listed.available.some((entry) => entry.id === 'extra-reference' && entry.role === 'onDemand'))
  assert.ok(!listed.available.some((entry) => entry.role === 'deprecated'))
  const loaded = await engine.loadById({ workspaceRoot: root, id: 'extra-reference' })
  assert.equal(loaded.ok, true)
  assert.match(loaded.text, /Alpha guidance/)
  assert.equal((await engine.loadById({ workspaceRoot: root, id: 'old-template' })).code, 'deprecated')
  assert.equal((await engine.loadById({ workspaceRoot: root, id: 'not-real' })).code, 'not_found')

  const sectionRoot = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n',
    'context/sections.md': '# Guide\n\nIntro.\n\n## One\n\nFirst section text.\n\n### Nested\n\nNested detail.\n\n## Two\n\nSecond section text.\n',
  })
  await writeFakeContext(sectionRoot)
  await writeManifest(sectionRoot, baseManifest({ recipes: [{ id: 'sections', role: 'recipe', title: 'Sections', description: 'Sections guide.', sources: ['context/sections.md'], triggers: ['sections'], maxTokens: 100 }] }))
  const sections = new GuidanceEngine()
  const two = await sections.loadById({ workspaceRoot: sectionRoot, id: 'sections', section: 'Two' })
  assert.equal(two.ok, true)
  assert.match(two.text, /Second section text\./)
  assert.ok(!two.text.includes('First section text.'))
  const nested = await sections.loadById({ workspaceRoot: sectionRoot, id: 'sections', section: 'One' })
  assert.match(nested.text, /Nested detail\./)
  assert.equal((await sections.loadById({ workspaceRoot: sectionRoot, id: 'sections', section: 'Nope' })).code, 'section_missing')

  const longRoot = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n\nAlways follow policy.\n',
    'context/long.md': `${'Long guidance sentence. '.repeat(200)}\n`,
  })
  await writeFakeContext(longRoot)
  await writeManifest(longRoot, baseManifest({ recipes: [{ id: 'long', role: 'recipe', title: 'Long recipe', description: 'Over budget.', sources: ['context/long.md'], triggers: ['long'], maxTokens: 40 }] }))
  const truncated = await new GuidanceEngine().prepare({ workspaceRoot: longRoot, promptText: 'use the long recipe' })
  assert.equal(truncated.recipeTruncated, true)
  assert.match(truncated.packetText, /guidance truncated: entry exceeds its declared token budget/)
})

test('missing or malformed manifest is a graceful no-op and the tool reports it', async (t) => {
  const empty = await makeWorkspace(t, {})
  const missing = await new GuidanceEngine().prepare({ workspaceRoot: empty, promptText: 'edit slides 1 and 2' })
  assert.equal(missing.available, false)
  assert.equal(missing.reason, 'manifest_missing')
  const missingTool = await new GuidanceEngine().loadById({ workspaceRoot: empty, id: 'anything' })
  assert.equal(missingTool.ok, false)
  assert.equal(missingTool.code, 'manifest_missing')
  assert.match(missingTool.message, /No guidance manifest found/)
  const bad = await makeWorkspace(t, { 'context/harness-manifest.json': '{ not json' })
  const malformed = await new GuidanceEngine().prepare({ workspaceRoot: bad, promptText: 'edit slides 1 and 2' })
  assert.equal(malformed.available, false)
  assert.equal(malformed.reason, 'manifest_invalid')
})

test('delivery injects only for registered Marp sessions, dedupes core across turns, and logs selection-vs-injection timing', async (t) => {
  const root = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n\nAlways follow the repository policy.\n',
    'context/box.md': '# Boxes\n\nUse the canonical box layout.\n',
    'lessons/a/deck.md': '# First\n\n---\n\n# Second\n',
    'context/on-demand.md': '# Deeper\n\nOn-demand detail.\n',
  })
  await writeFakeContext(root)
  await writeManifest(root, baseManifest({
    recipes: [{ id: 'box-grids', role: 'recipe', title: 'Boxed grids', description: 'Boxes.', sources: ['context/box.md'], triggers: ['boxed', 'columns'], priority: 100, maxTokens: 100 }],
    onDemand: [{ id: 'deeper', role: 'onDemand', title: 'Deeper', description: 'Deep.', sources: ['context/on-demand.md'], triggers: ['deeper'], maxTokens: 100 }],
  }))
  const delivery = createGuidanceDelivery()
  assert.equal(delivery.markSession('session-marp'), true)
  assert.equal(delivery.isSession('session-marp'), true)
  assert.equal(delivery.isSession('session-other'), false)
  let prior = []
  const agent = { session: { id: 'session-marp', header: { cwd: root }, deriveMessages: () => prior } }
  const prompt = 'In lessons/a/deck.md change slides 1 and 2 to boxed columns with labels.'
  const enter = async (message) => ({ kind: 'enter', messages: [message] })
  const first = await delivery.preStep({ agent, messages: [userMessage(prompt)], step: 1 }, () => enter(userMessage(prompt)))
  assert.equal(first.messages.length, 2)
  const injected = first.messages.at(-1)
  assert.equal(injected.source.kind, 'guidance-router')
  assert.equal(injected.source.form, 'instructions')
  assert.match(injected.content[0].text, /## 2\. Task recipe — Boxed grids/)
  assert.match(injected.content[0].text, /===== slide 1 =====/)
  assert.equal(injected.source.tokens.total < 8000, true)

  const metricsPath = path.join(root, '.harness', 'guidance-metrics.jsonl')
  let metrics = (await fs.readFile(metricsPath, 'utf8')).trim().split(/\r?\n/).map((line) => JSON.parse(line))
  let injections = metrics.filter((event) => event.type === 'inject')
  assert.equal(injections.length, 1)
  assert.equal(injections[0].coreFromBaseline, false)
  assert.equal(typeof injections[0].timingBreakdown.selectionMs, 'number')
  assert.equal(typeof injections[0].timingBreakdown.injectionMs, 'number')
  assert.equal(typeof injections[0].timingBreakdown.targetResolutionMs, 'number')

  // A second human turn in the same session sees the previous full packet in
  // derived history, so core is recognised and not injected again.
  prior = first.messages
  const secondMessage = userMessage('Change slide 2 to boxed columns as well.')
  const second = await delivery.preStep({ agent, messages: [secondMessage], step: 1 }, () => enter(secondMessage))
  assert.equal(second.messages.length, 2)
  const secondInjected = second.messages.at(-1)
  assert.equal(secondInjected.source.kind, 'guidance-router')
  metrics = (await fs.readFile(metricsPath, 'utf8')).trim().split(/\r?\n/).map((line) => JSON.parse(line))
  injections = metrics.filter((event) => event.type === 'inject')
  assert.equal(injections.length, 2)
  assert.equal(injections[1].coreFromBaseline, true)
  assert.ok(!secondInjected.content[0].text.includes('Always follow the repository policy.'), 'core body is not repeated across turns')

  // An unregistered DSH session is untouched even if a manifest exists.
  const otherAgent = { session: { id: 'session-other', header: { cwd: root }, deriveMessages: () => [] } }
  const otherMessage = userMessage('Change slide 1 in lessons/a/deck.md to boxed columns.')
  const untouched = await delivery.preStep({ agent: otherAgent, messages: [otherMessage], step: 1 }, () => enter(otherMessage))
  assert.equal(untouched.messages.length, 1)
  assert.equal(untouched.messages[0], otherMessage)

  // The loader is useful inside registered Marp chats and refuses other chats.
  const listed = await delivery.tool.execute({}, { agent })
  assert.equal(listed.ok, true)
  assert.match(listed.text, /Available guidance entries:/)
  const loaded = await delivery.tool.execute({ id: 'deeper' }, { agent })
  assert.equal(loaded.ok, true)
  assert.match(loaded.text, /On-demand detail\./)
  const refused = await delivery.tool.execute({ id: 'deeper' }, { agent: otherAgent })
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'out_of_scope')
})

test('the built Marp chat client registers created and forked sessions for scoped guidance', async () => {
  const root = path.resolve(import.meta.dirname, '..')
  const source = await fs.readFile(path.join(root, 'src', 'agent-chat.jsx'), 'utf8')
  const built = await fs.readFile(path.join(root, 'client.js'), 'utf8')
  assert.match(source, /SESSION_REGISTER_ENDPOINT = '\/api\/marp-preview\/session-register'/)
  assert.ok(source.includes('await registerDeckSession(id)'), 'chat and New deck paths must register their session id')
  assert.ok(built.includes('/api/marp-preview/session-register'), 'the bundled client must carry the registration call')
})

test('the manifest selection fixture helper reports exact matches for the meta-authoring intent', async (t) => {
  const root = await makeWorkspace(t, {
    'AGENTS.md': '# Policy\n',
    'context/box.md': 'Boxes.\n',
    'context/guide.md': 'Guidance authoring.\n',
    'context/default.md': defaultGuide,
  })
  await writeFakeContext(root)
  await writeManifest(root, baseManifest({
    selectionFixtures: 'context/fixtures.json',
    recipes: [
      { id: 'box-grids', role: 'recipe', title: 'Boxes', description: 'Boxes.', sources: ['context/box.md'], triggers: ['boxed', 'grids'], priority: 100, maxTokens: 100 },
      { id: 'guidance-authoring', role: 'recipe', title: 'Guidance changes', description: 'Guidance.', sources: ['context/guide.md'], triggers: [{ phrase: 'guidance', weight: 40 }], exclude: ['what is'], priority: 120, maxTokens: 100 },
      { id: 'slide-edit', role: 'recipe', title: 'Default', description: 'Default.', sources: ['context/default.md'], triggers: ['slide', 'edit'], default: true, maxTokens: 100 },
    ],
  }))
  await fs.writeFile(path.join(root, 'context', 'fixtures.json'), JSON.stringify([
    { name: 'change guidance', prompt: 'Change the style guidance on this point.', expect: 'guidance-authoring' },
    { name: 'ask about guidance', prompt: 'What is the guidance on boxed grids?', expect: 'box-grids' },
  ]), 'utf8')
  const model = await loadGuidanceModel(root)
  const report = await evaluateSelectionFixtures(model, 'context/fixtures.json')
  assert.equal(report.accuracy, 1)
  assert.equal(report.total, 2)
})
