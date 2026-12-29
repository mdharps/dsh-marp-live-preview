import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { GuidanceEngine } from './guidance/engine.js'
import { DEFAULT_MANIFEST_PATH } from './guidance/manifest.js'
import { GuidanceMetrics, metricsFileFor } from './guidance/metrics.js'
import { attachmentNamesFromMessage, isHumanPromptMessage, messageText } from './guidance/packet.js'

const TOOL_NAME = 'guidance_load'
const MAX_SCOPED_SESSIONS = 5000

const TOOL_DESCRIPTION = [
  'Load additional repository guidance from this workspace\'s guidance manifest by stable id.',
  'The first request already includes core policy, the best matching recipe, and current target context; do not re-read those files.',
  'Call this only for a different task recipe or an on-demand reference. Omit id to list available entries.',
  'Use section to retrieve one heading from a long reference instead of the whole entry.',
  'Available in Marp deck chats when the workspace has context/harness-manifest.json.',
].join(' ')

const TOOL_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string', description: 'Manifest entry id (for example a recipe or on-demand reference); omit to list available entries.' },
    section: { type: 'string', description: 'Optional exact heading from a source file when only one section is needed.' },
  },
}

const TOOL_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean' },
    id: { type: 'string' },
    title: { type: 'string' },
    role: { type: 'string' },
    text: { type: 'string' },
    tokens: { type: 'integer' },
    maxTokens: { type: 'integer' },
    error: { type: 'string' },
    available: { type: 'array' },
  },
}

function compactSelection(selection) {
  return {
    recipeId: selection.recipeId,
    fallback: selection.fallback,
    score: selection.score,
    matches: selection.matches,
    candidates: selection.candidates?.map((item) => ({ id: item.id, score: item.score })),
  }
}

function renderToolResult(_args, value) {
  if (value && typeof value.text === 'string' && value.text) return [{ type: 'text', text: value.text }]
  if (value?.available) {
    const rows = value.available.map((entry) => `- ${entry.id} (${entry.role}, ~${entry.tokens}/${entry.maxTokens} tokens) — ${entry.title}`)
    return [{ type: 'text', text: `Available guidance entries:\n${rows.join('\n')}` }]
  }
  return [{ type: 'text', text: value?.error || 'No guidance returned.' }]
}

/**
 * Manifest-driven guidance for chats started by the Marp preview panel.
 *
 * The wider DSH profile is deliberately untouched: a session must be registered
 * by the Marp Host (the client's session-register call or the strict-mode
 * warmup) before a human prompt receives an injected packet. A workspace
 * without `context/harness-manifest.json` is still a no-op. This keeps the
 * feature scoped to Marp deck chats rather than every DSH conversation.
 *
 * @param {{
 *   manifestPath?: string,
 *   includeSubagents?: boolean,
 *   logger?: { warn?: (message: string, meta?: unknown) => void },
 * }} [options]
 */
export function createGuidanceDelivery({ manifestPath = DEFAULT_MANIFEST_PATH, includeSubagents = false, logger = undefined } = {}) {
  const engine = new GuidanceEngine({ manifestPath })
  const sessions = new Map()
  const activeMetrics = new Map()
  const callNames = new Map()
  const warned = new Set()

  const warn = (message, error) => {
    const text = String(message)
    if (warned.has(text)) return
    warned.add(text)
    try { logger?.warn?.(`marp-guidance: ${text}`, error ? { error: error?.message || String(error) } : undefined) } catch { /* optional logging */ }
  }

  /** Remember that a Session belongs to a Marp deck chat. */
  const markSession = (sessionId) => {
    if (typeof sessionId !== 'string' || !sessionId.trim()) return false
    const id = sessionId.trim()
    sessions.delete(id)
    sessions.set(id, Date.now())
    while (sessions.size > MAX_SCOPED_SESSIONS) sessions.delete(sessions.keys().next().value)
    return true
  }

  const isSession = (sessionId) => typeof sessionId === 'string' && sessions.has(sessionId)

  /**
   * `agent/pre-step` listener. Always calls next() first so the final batch and
   * DSH's agent-instructions baseline are visible. Only registered Marp sessions
   * with a manifest are changed.
   */
  const preStep = async ({ agent, messages, step, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || signal?.aborted) return decision
    if (step !== 1) return decision
    const sessionId = agent?.session?.id
    if (!isSession(sessionId)) return decision
    const human = (messages ?? []).filter(isHumanPromptMessage)
    if (human.length === 0) return decision
    const header = agent?.session?.header
    if (!includeSubagents && header?.origin === 'subagent') return decision
    const workspaceRoot = header?.cwd
    if (!workspaceRoot) return decision
    const promptText = human.map(messageText).filter(Boolean).join('\n\n')
    if (!promptText.trim()) return decision
    const attachedPaths = [...new Set(human.flatMap(attachmentNamesFromMessage))]
    // The claimed batch carries this turn's baseline; prior turns may already
    // contain the workspace-instructions core or an earlier guidance packet.
    let priorMessages = []
    try {
      if (typeof agent.session?.deriveMessages === 'function') priorMessages = agent.session.deriveMessages()
    } catch { /* history unavailable: claimed baseline is still checked */ }
    const baselineTexts = [...priorMessages, ...(decision.messages ?? [])]
      .filter((message) => message?.source?.kind !== 'user' && messageText(message).trim())
      .map(messageText)
    const startedAt = Date.now()
    const started = performance.now()
    let prepared
    try {
      prepared = await engine.prepare({ workspaceRoot, promptText, baselineTexts, attachedPaths })
    } catch (error) {
      warn('guidance selection failed; leaving the turn unchanged', error)
      return decision
    }
    if (!prepared.available) {
      if (prepared.reason !== 'manifest_missing') warn(`guidance manifest unavailable (${prepared.reason}); leaving the turn unchanged`, new Error(prepared.error ?? prepared.reason))
      return decision
    }
    const packet = prepared
    const model = packet.model
    const metricsFile = metricsFileFor({ workspaceRoot, manifest: model.manifest, config: {} })
    const metrics = new GuidanceMetrics({ file: metricsFile })
    const messageId = String(randomUUID())
    const source = {
      kind: 'guidance-router',
      form: 'instructions',
      version: 1,
      revision: packet.revision,
      selection: compactSelection(packet.selection),
      target: packet.target,
      tokens: packet.tokens,
      messageId,
    }
    const guidanceMessage = {
      id: messageId,
      role: 'user',
      content: [{ type: 'text', text: packet.packetText }],
      source,
    }
    const durationMs = performance.now() - started
    const timings = packet.timings ?? {}
    const appendMs = Math.max(0, durationMs - (timings.totalMs ?? durationMs))
    const injectionMs = (timings.packetMs ?? 0) + appendMs
    metrics.write({
      type: 'inject',
      sessionId,
      workspaceRoot,
      startedAt,
      injectedAt: Date.now(),
      durationMs: Math.round(durationMs * 100) / 100,
      timingBreakdown: {
        loadMs: timings.loadMs ?? null,
        targetResolutionMs: timings.targetMs ?? null,
        selectionMs: timings.selectionMs ?? null,
        packetAssemblyMs: timings.packetMs ?? null,
        appendMs: Math.round(appendMs * 100) / 100,
        injectionMs: Math.round(injectionMs * 100) / 100,
        totalMs: Math.round(durationMs * 100) / 100,
      },
      selection: compactSelection(packet.selection),
      attachedPaths,
      target: packet.targetDetails,
      tokens: packet.tokens,
      revision: packet.revision,
      coreFromBaseline: packet.coreFromBaseline,
      messageId,
      blocks: packet.blocks,
    })
    if (metricsFile) activeMetrics.set(sessionId, metricsFile)
    return { ...decision, messages: [...(decision.messages ?? []), guidanceMessage] }
  }

  /** Durable session event summaries for local timing/debug telemetry. */
  const onSessionEvent = (session, event) => {
    if (!event || !isSession(session?.id)) return
    const metricsFile = activeMetrics.get(session.id)
    if (!metricsFile) return
    const type = event.type
    if (!['turn/start', 'turn/end', 'step/start', 'step/end', 'assistant/message', 'tool/call', 'tool/result', 'user/message'].includes(type)) return
    const metrics = new GuidanceMetrics({ file: metricsFile })
    const base = { type: 'phase', phase: type, sessionId: session.id, seq: event.seq, eventTime: event.time }
    if (type === 'tool/call') {
      const callId = event.data?.callId
      if (callId) callNames.set(`${session.id}:${callId}`, event.data?.name)
      metrics.write({ ...base, tool: { callId, name: event.data?.name } })
    } else if (type === 'tool/result') {
      const callId = event.data?.message?.callId ?? event.data?.callId
      metrics.write({ ...base, tool: { callId, name: callNames.get(`${session.id}:${callId}`), isError: Boolean(event.data?.message?.isError ?? event.data?.isError) } })
    } else if (type === 'turn/end') {
      metrics.write({ ...base, reason: event.data?.reason?.kind ?? null })
    } else if (type === 'assistant/message') {
      const data = event.data ?? {}
      metrics.write({ ...base, toolCalls: (data.message?.content ?? data.content ?? []).filter((part) => part?.type === 'tool-call' || part?.type === 'tool_call').length })
    } else {
      metrics.write(base)
    }
  }

  const tool = {
    name: TOOL_NAME,
    description: TOOL_DESCRIPTION,
    parameters: TOOL_PARAMETERS,
    output: { schema: TOOL_OUTPUT_SCHEMA, render: renderToolResult },
    async execute(args, exec) {
      const started = performance.now()
      const agent = exec?.agent
      const sessionId = agent?.session?.id
      const workspaceRoot = agent?.session?.header?.cwd
      if (!sessionId || !isSession(sessionId)) {
        return { ok: false, code: 'out_of_scope', error: 'guidance_load is available only in Marp deck chats.', text: 'guidance_load is available only in Marp deck chats.' }
      }
      if (!workspaceRoot) {
        return { ok: false, code: 'no_workspace', error: 'guidance_load needs an Agent-backed workspace session.', text: 'guidance_load failed: no workspace is available for this Agent.' }
      }
      let value
      try {
        value = await engine.loadById({ workspaceRoot, id: args?.id, section: args?.section })
      } catch (error) {
        value = { ok: false, code: 'load_failed', error: error?.message || String(error) }
      }
      let text
      if (value.ok && value.available) {
        const rows = value.available.map((entry) => `- ${entry.id} (${entry.role}, ~${entry.tokens}/${entry.maxTokens} tokens) — ${entry.title}`)
        text = `Available guidance entries:\n${rows.join('\n')}`
      } else if (value.ok) {
        const origin = value.role === 'recipe' ? 'automatic recipe source' : `${value.role} entry`
        text = `## ${value.title} (${value.id}, ${origin})\nSources: ${value.sources.join(', ')}${value.requestedSection ? ` · section: ${value.requestedSection}` : ''}\n\n${value.text}\n\n[guidance_load: ${value.tokens} estimated tokens, budget ${value.maxTokens}${value.truncated ? ', truncated' : ''}]`
      } else {
        text = `guidance_load failed (${value.code || 'error'}): ${value.error || value.message || 'unknown error'}`
      }
      const metricsFile = metricsFileFor({ workspaceRoot, manifest: { telemetry: { file: value.telemetryFile ?? undefined } }, config: {} })
      const metrics = new GuidanceMetrics({ file: metricsFile })
      metrics.write({ type: 'tool', sessionId, tool: TOOL_NAME, startedAt: Date.now(), durationMs: Math.round((performance.now() - started) * 100) / 100, id: args?.id ?? null, section: args?.section ?? null, ok: Boolean(value.ok), code: value.code ?? null, tokens: value.tokens ?? null, maxTokens: value.maxTokens ?? null, truncated: Boolean(value.truncated) })
      return { ...value, ...(value.ok && value.available ? { ok: true } : {}), text, ...(value.ok ? {} : { error: value.error || value.message || 'guidance_load failed' }) }
    },
  }

  return { markSession, isSession, preStep, onSessionEvent, tool, engine }
}
