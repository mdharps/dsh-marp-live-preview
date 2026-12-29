import { matchesAny } from './glob.js'

/** Collapse whitespace and case for phrase/keyword matching. */
function normalizePhrase(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

function phraseMatches(text, phrase) {
  const needle = normalizePhrase(phrase)
  if (!needle) return false
  const pattern = needle
    .split(' ')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+')
  return new RegExp(`(?<![a-z0-9_])${pattern}(?![a-z0-9_])`, 'i').test(text)
}

/** @param {any} trigger @param {{ text:string, classes:Set<string>, extensions:Set<string>, paths:string[], attached:string[] }} context */
export function triggerMatches(trigger, context) {
  if (typeof trigger === 'string') {
    return phraseMatches(context.text, trigger) ? [{ trigger, kind: 'prompt', weight: 2 }] : []
  }
  if (!trigger || typeof trigger !== 'object') return []
  // Weighted phrase trigger for explicit meta-intent (for example "guidance"
  // or "manifest"). It uses the same word-boundary phrase match as a string
  // trigger, but a declared weight lets an unambiguous routing intent outrank
  // incidental topic keywords/classes.
  if (Object.hasOwn(trigger, 'phrase')) {
    const weight = Number.isFinite(Number(trigger.weight)) ? Number(trigger.weight) : 2
    const phrases = Array.isArray(trigger.phrase) ? trigger.phrase : [trigger.phrase]
    const out = []
    for (const phrase of phrases) {
      if (typeof phrase === 'string' && phrase.trim() && phraseMatches(context.text, phrase)) {
        out.push({ trigger: `phrase:${phrase}${weight !== 2 ? `@${weight}` : ''}`, kind: 'phrase', weight })
      }
    }
    return out
  }
  const matches = []
  for (const [kind, value] of Object.entries(trigger)) {
    const values = Array.isArray(value) ? value : [value]
    if (kind === 'class') {
      for (const token of values) if (context.classes.has(String(token).toLocaleLowerCase())) matches.push({ trigger: `class:${token}`, kind: 'class', weight: 6 })
    } else if (kind === 'extension') {
      for (const token of values) {
        const ext = String(token).toLocaleLowerCase().startsWith('.') ? String(token).toLocaleLowerCase() : `.${String(token).toLocaleLowerCase()}`
        if (context.extensions.has(ext)) matches.push({ trigger: `extension:${ext}`, kind: 'extension', weight: 4 })
      }
    } else if (kind === 'path') {
      for (const token of values) if (matchesAnyAny(context.paths, [String(token)])) matches.push({ trigger: `path:${token}`, kind: 'path', weight: 4 })
    } else if (kind === 'attached') {
      for (const token of values) if (matchesAnyAny(context.attached, [String(token)])) matches.push({ trigger: `attached:${token}`, kind: 'attached', weight: 5 })
    }
  }
  return matches
}

function matchesAnyAny(values, patterns) {
  return values.some((value) => matchesAny(value, patterns))
}

/**
 * Deterministic, fast selection: score matching prompt keywords and target
 * signals; a manifest entry with `default: true` is consulted only when no
 * non-default recipe matches. No model call or fuzzy embedding is needed.
 * @param {any} model
 * @param {{ promptText:string, classes?:Iterable<string>, fileTypes?:Iterable<string>, paths?:string[], attachedPaths?:string[] }} input
 */
export function selectRecipe(model, input = {}) {
  const text = String(input.promptText ?? '')
  const context = {
    text,
    classes: new Set([...(input.classes ?? [])].map((value) => String(value).toLocaleLowerCase())),
    extensions: new Set([...(input.fileTypes ?? [])].map((value) => {
      const ext = String(value).toLocaleLowerCase()
      return ext.startsWith('.') ? ext : `.${ext}`
    })),
    paths: (input.paths ?? []).map(String),
    attached: (input.attachedPaths ?? []).map(String),
  }
  const specific = []
  const fallback = []
  for (const recipe of model.recipes ?? []) {
    const matches = []
    for (const trigger of recipe.triggers ?? []) matches.push(...triggerMatches(trigger, context))
    const excludedBy = []
    for (const trigger of recipe.exclude ?? []) excludedBy.push(...triggerMatches(trigger, context))
    const score = matches.reduce((total, item) => total + item.weight, 0)
    const evaluated = { recipe, score, matches, excludedBy, eligible: matches.length > 0 && excludedBy.length === 0 }
    if (recipe.default === true) fallback.push(evaluated)
    else specific.push(evaluated)
  }
  const ranked = (list) => list.filter((item) => item.eligible).sort((a, b) => b.score - a.score || (Number(b.recipe.priority ?? 0) - Number(a.recipe.priority ?? 0)) || String(a.recipe.id).localeCompare(String(b.recipe.id)))
  const specificRanked = ranked(specific)
  const fallbackRanked = ranked(fallback)
  const winner = specificRanked[0] ?? fallbackRanked[0] ?? null
  const sortedCandidates = [...specificRanked, ...fallbackRanked]
    .filter((item) => item !== winner).slice(0, 3)
    .map((item) => ({ id: item.recipe.id, score: item.score, priority: item.recipe.priority ?? 0, matches: item.matches.map((entry) => entry.trigger) }))
  if (!winner) {
    return {
      recipeId: null,
      title: null,
      fallback: false,
      score: 0,
      matches: [],
      candidates: [],
      reason: specific.length === 0 && fallback.length === 0 ? 'manifest has no recipes' : 'no recipe trigger matched',
      context: { classes: [...context.classes], extensions: [...context.extensions], paths: context.paths, attached: context.attached },
    }
  }
  const isFallback = winner.recipe.default === true && specificRanked.length === 0
  const labels = winner.matches.map((entry) => entry.trigger)
  return {
    recipeId: winner.recipe.id,
    title: winner.recipe.title ?? winner.recipe.id,
    fallback: isFallback,
    score: winner.score,
    matches: labels,
    matchDetails: winner.matches,
    candidates: sortedCandidates,
    excluded: specific.filter((item) => item.matches.length > 0 && excludedByNonEmpty(item)).map((item) => ({ id: item.recipe.id, excludedBy: item.excludedBy.map((entry) => entry.trigger) })),
    reason: isFallback ? `no specific recipe matched; default recipe ${winner.recipe.id} applies` : `best match for ${winner.matches.map((entry) => entry.trigger).join(', ')}`,
    context: { classes: [...context.classes], extensions: [...context.extensions], paths: context.paths, attached: context.attached },
  }
}

function excludedByNonEmpty(item) {
  return item.excludedBy.length > 0
}

/**
 * Load arbitrary selection fixtures from the manifest-referenced JSON file.
 * Each fixture is a prompt plus optional target signals and an expected recipe
 * id (`null` means no recipe should be selected). Rule prose never lives here.
 * @param {any} model
 * @param {string|undefined} fixturesValue
 */
export async function loadSelectionFixtures(model, fixturesValue) {
  if (!fixturesValue) return []
  const fs = await import('node:fs/promises')
  const path = await import('node:path')
  const absolute = path.isAbsolute(fixturesValue) ? fixturesValue : path.resolve(model.root, fixturesValue)
  const parsed = JSON.parse(await fs.readFile(absolute, 'utf8'))
  if (Array.isArray(parsed)) return parsed
  if (parsed && Array.isArray(parsed.fixtures)) return parsed.fixtures
  throw new Error('selection fixtures must be an array or an object with a fixtures array')
}

/** Evaluate the manifest's selection fixtures; returns accuracy details. */
export async function evaluateSelectionFixtures(model, fixturesValue) {
  const fixtures = await loadSelectionFixtures(model, fixturesValue)
  const results = fixtures.map((fixture) => {
    const signals = fixture.signals ?? {}
    const selected = selectRecipe(model, {
      promptText: fixture.prompt,
      classes: fixture.classes ?? signals.classes,
      fileTypes: fixture.fileTypes ?? signals.fileTypes,
      paths: fixture.paths ?? signals.paths,
      attachedPaths: fixture.attachedPaths ?? signals.attachedPaths ?? signals.attached,
    })
    const expected = fixture.expect ?? null
    return { name: fixture.name ?? fixture.prompt, expect: expected, actual: selected.recipeId, pass: selected.recipeId === expected, fallback: selected.fallback, matches: selected.matches, candidates: selected.candidates }
  })
  const passed = results.filter((result) => result.pass).length
  return { total: results.length, passed, accuracy: results.length === 0 ? 0 : passed / results.length, results }
}
