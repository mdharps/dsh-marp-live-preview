import { estimateTokens, truncateToTokens } from './tokens.js'

/** Normalize line endings and whitespace for baseline-contained comparisons. */
export function normalizeForCompare(text) {
  return String(text ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function shellArg(value) {
  const text = String(value)
  return /\s/.test(text) ? JSON.stringify(text) : text
}

/** Fill repository command templates with the resolved target values. */
export function formatCommand(template, target) {
  if (!Array.isArray(template) || template.length === 0) return ''
  return template.map((part) => String(part).replace(/\{(deck|slides|root)\}/g, (_, key) => {
    if (key === 'deck') return target?.deck ? shellArg(target.deck) : '<deck>'
    if (key === 'slides') return target?.slideNumbers?.length ? target.slideNumbers.join(',') : '<slides>'
    return target?.root ?? '<workspace>'
  })).join(' ')
}

/**
 * Build the model-facing guidance message. Labels and precedence are part of
 * the injected protocol; all substantive policy and recipe prose comes from
 * the manifest's source files.
 * @param {{
 *   model:any,
 *   selection:any,
 *   target:any,
 *   baselineTexts?:string[],
 *   verification?:any,
 *   targetMaxTokens?:number,
 * }} input
 */
export function buildGuidancePacket({ model, selection, target, baselineTexts = [], verification = undefined, targetMaxTokens = undefined }) {
  const baseline = baselineTexts.map(normalizeForCompare).filter(Boolean)
  let coreText = model.core?.text ?? ''
  let coreTruncated = false
  let coreFromBaseline = false
  if (coreText) {
    if (baseline.some((text) => text.includes(normalizeForCompare(coreText)))) {
      coreFromBaseline = true
    } else {
      const fitted = truncateToTokens(coreText, model.core.maxTokens)
      coreText = fitted.text
      coreTruncated = fitted.truncated
    }
  }
  const recipe = selection?.recipeId ? model.entries.get(selection.recipeId) : null
  let recipeText = recipe?.text ?? ''
  let recipeTruncated = false
  if (recipe) {
    const fitted = truncateToTokens(recipeText, recipe.maxTokens)
    recipeText = fitted.text
    recipeTruncated = fitted.truncated
  }
  const blocks = []
  let coreTokens = 0
  let recipeTokens = 0
  let targetTokens = 0
  const coreLabel = '## 1. Repository policy (core, always-on)'
  if (model.core) {
    if (coreFromBaseline) {
      const note = `Source: ${model.core.sources.map((source) => source.path).join(', ')} — already supplied by the harness workspace instructions above (about ${model.core.tokens} estimated tokens). Apply it; direct user instructions take precedence.`
      blocks.push(`${coreLabel}\n${note}`)
      coreTokens = estimateTokens(note)
    } else {
      const note = `Source: ${model.core.sources.map((source) => source.path).join(', ')}${coreTruncated ? ' (truncated to the core budget)' : ''}`
      blocks.push(`${coreLabel}\n${note}\n\n${coreText}`)
      coreTokens = estimateTokens(note) + estimateTokens(coreText)
    }
  }

  let recipeLabel = '## 2. Task recipe'
  if (recipe) {
    const why = selection.fallback
      ? 'No specific recipe matched; this is the manifest default slide-edit recipe.'
      : `Selected by: ${selection.matches.join(', ')}.`
    recipeLabel = `## 2. Task recipe — ${recipe.title}`
    blocks.push(`${recipeLabel}\n${why}\nSource: ${recipe.sources.map((source) => source.path).join(', ')}${recipeTruncated ? ' (truncated to the recipe budget)' : ''}\n\n${recipeText}`)
    recipeTokens = estimateTokens(recipeLabel) + estimateTokens(why) + estimateTokens(recipeText)
  } else {
    blocks.push(`${recipeLabel} — none selected\nNo task recipe matched confidently. Use the core policy and the target context. If a different task type applies, call guidance_load to request a specific recipe by id; do not read the whole guidance library.`)
    recipeTokens = estimateTokens(blocks.at(-1))
  }

  let targetLabel = '## 3. Current target'
  let targetAddedTokens = 0
  if (target?.deck) {
    const lines = [`Deck: ${target.deck}`]
    lines.push(`Requested rendered slides: ${target.slideNumbers?.length ? target.slideNumbers.join(', ') : '(none named; see the slide map below)'}`)
    lines.push(`Resolved by: ${target.resolvedBy === 'explicit' ? 'explicit path in the request' : target.resolvedBy === 'attached' ? 'attached file name matching one lesson deck' : 'most recently modified lesson deck (git status / file time)'}`)
    lines.push('Use this block as the current markup for the requested slides. When the markup and the slide map are both present without a truncation note, they are complete: edit directly from this block instead of re-reading the deck or unrelated slides.')
    if (target.slidesTruncated > 0) lines.push(`Note: ${target.slidesTruncated} additional requested slides omitted by the per-request slide limit.`)
    if (target.context) {
      lines.push('Current target information from the repository context command (read-only; includes the rendered slide map and requested slide markup):')
      lines.push('```text')
      lines.push(target.context)
      lines.push('```')
    } else if (target.contextError) {
      lines.push(`Target context command did not complete: ${String(target.contextError).split('\n')[0].slice(0, 240)}`)
      lines.push('The deck path above is still authoritative; inspect the deck only as needed.')
    }
    let body = lines.join('\n')
    const fitted = truncateToTokens(body, Number(targetMaxTokens ?? model.target?.maxTokens ?? 2400))
    body = fitted.text
    blocks.push(`${targetLabel}\n${body}`)
    targetAddedTokens = estimateTokens(targetLabel) + estimateTokens(body)
    targetTokens = targetAddedTokens
  } else {
    blocks.push(`${targetLabel} — none resolved\nNo target deck was named or resolved as a recent lesson. Do not search unrelated decks; use an explicit path if one is needed.`)
    targetTokens = estimateTokens(blocks.at(-1))
  }

  let verificationText = ''
  const recipeCommand = recipe?.verify ?? verification?.command
  if (Array.isArray(recipeCommand) && recipeCommand.length > 0 && target?.deck) {
    const command = formatCommand(recipeCommand, { ...target, root: model.root })
    verificationText = `## 4. Verification\nRecommended focused check after editing this target (one command, requested slides only):\n\`\`\`text\n${command}\n\`\`\`\nRead only the result for the requested slides and stop once they pass; do not run a full-deck sweep for a focused edit.${verification?.description ? `\n${verification.description}` : ''}`
    blocks.push(verificationText)
  }

  const others = (model.recipes ?? []).filter((entry) => entry.id !== recipe?.id && entry.default !== true).map((entry) => entry.id)
  const onDemand = (model.onDemand ?? []).map((entry) => entry.id)
  const demandLine = [
    '## 5. Optional on-demand guidance',
    'If the task changes or you need detail from another reference, call `guidance_load` with a stable id; do not read unrelated guidance files.',
    ...(others.length > 0 ? [`Other recipes: ${others.join(', ')}.`] : []),
    ...(onDemand.length > 0 ? [`On-demand references: ${onDemand.join(', ')}.`] : []),
  ].join('\n')
  blocks.push(demandLine)

  const header = [
    '<guidance-context version="1">',
    'Precedence: direct user instruction > current repository policy > task recipe > examples.',
    'This is automatically selected guidance for this turn. Do not re-read the guidance already included here; request only a missing recipe/reference by id if needed.',
  ].join('\n')
  const footer = '</guidance-context>'
  const packetText = `${header}\n\n${blocks.join('\n\n')}\n\n${footer}`
  const totalTokens = estimateTokens(packetText)
  const coreInRequest = coreFromBaseline ? (model.core?.tokens ?? 0) : coreTokens
  const overhead = Math.max(0, totalTokens - coreTokens - recipeTokens - targetTokens)
  return {
    packetText,
    revision: model.revision,
    selection,
    target: target ? { deck: target.deck, slideNumbers: target.slideNumbers ?? [], resolvedBy: target.resolvedBy, contextOk: target.contextOk, classes: target.classes ?? [] } : null,
    coreFromBaseline,
    coreTruncated,
    recipeTruncated,
    tokens: {
      core: coreTokens,
      recipe: recipeTokens,
      target: targetTokens,
      overhead,
      total: totalTokens,
      coreInRequest,
      baselinePlusAdded: coreInRequest + totalTokens,
    },
    blocks: {
      core: model.core ? { id: model.core.id, sources: model.core.sources.map((source) => source.path), truncated: coreTruncated, fromBaseline: coreFromBaseline } : null,
      recipe: recipe ? { id: recipe.id, title: recipe.title, sources: recipe.sources.map((source) => source.path), truncated: recipeTruncated } : null,
      target: target ? { deck: target.deck, slideNumbers: target.slideNumbers ?? [], resolvedBy: target.resolvedBy } : null,
      verification: verificationText ? formatCommand(recipeCommand, { ...target, root: model.root }) : null,
    },
  }
}

/** Extract model-facing text from a DSH message (defensive over content block shapes). */
export function messageText(message) {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (!Array.isArray(message.content)) return ''
  return message.content.filter((part) => part && part.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n')
}

/** Whether a claimed message is the human prompt that starts/continues a turn. */
export function isHumanPromptMessage(message) {
  return Boolean(message && message.role === 'user' && message.source?.kind === 'user')
}

/**
 * Display names of file/image attachments carried by a human message. DSH
 * normalizes attachments into content blocks with a sanitized `name`; the
 * stored bytes are not workspace paths, so only names/file types are signals.
 */
export function attachmentNamesFromMessage(message) {
  const names = []
  for (const part of Array.isArray(message?.content) ? message.content : []) {
    if (!part || (part.type !== 'file' && part.type !== 'image')) continue
    const name = part.attachment?.name ?? part.name
    if (typeof name === 'string' && name.trim()) names.push(name.trim())
  }
  for (const key of ['attachments', 'files']) {
    if (!Array.isArray(message?.[key])) continue
    for (const item of message[key]) {
      const name = typeof item === 'string' ? item : item?.name ?? item?.attachment?.name
      if (typeof name === 'string' && name.trim()) names.push(name.trim())
    }
  }
  return names
}
