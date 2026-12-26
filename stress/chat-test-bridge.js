// A strict UI-test double for the parts of DSH's client session layer used by
// the embedded chat. It never calls a model or touches the user's profile.
function observable(initial) {
  let value = initial
  const listeners = new Set()
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set: (next) => {
      value = next
      for (const listener of [...listeners]) listener()
    },
  }
}

export function createTestBridge() {
  const sessions = new Map()
  const prompts = []
  const draftInitializations = []
  const creates = []
  const archived = new Set()
  const forks = []
  let serial = 0

  const bridge = {
    sessions: {
      async create({ workspaceId, sessionId, agentPreset }) {
        if (workspaceId !== 'synthetic') throw new Error('Unexpected workspace ' + workspaceId)
        const id = sessionId ?? `test-session-${++serial}`
        if (sessions.has(id)) throw new Error('Duplicate session ' + id)
        creates.push({ sessionId: id, workspaceId, agentPreset })
        const snapshot = observable({
          sessionId: id, running: false, openState: 'open', promptError: null,
          lastAgentError: null, openError: null, blank: true,
        })
        const eventSource = observable({ entries: [], hasMore: false, revision: 0 })
        const modelStore = observable({
          current: { provider: 'synthetic', model: 'test-model' }, groups: [],
          failures: [], status: 'ready', routable: true, pending: null, error: null,
        })
        const session = {
          sessionId: id,
          snapshot,
          eventSource,
          getSnapshot: snapshot.getSnapshot,
          subscribe: snapshot.subscribe,
          workspaceId,
        }
        sessions.set(id, { session, modelDirectory: { store: modelStore }, title: '', prompts: [], agentPreset })
        return id
      },
      async fork({ sessionId }) {
        const sourceRecord = sessions.get(sessionId)
        if (!sourceRecord) throw new Error('Unknown fork source ' + sessionId)
        const id = `test-session-${++serial}`
        const sourceEntries = sourceRecord.session.eventSource.getSnapshot().entries
        const inherited = sourceEntries.map((entry) => JSON.parse(JSON.stringify(entry)))
        // A primed guidance template holds only the reading turn. Its child gets
        // that reading and nothing from any earlier chat.
        if (archived.has(sessionId)) {
          inherited.unshift({
            type: 'event',
            event: {
              type: 'user/message', seq: 0, time: 1,
              data: { content: [{ type: 'text', text: 'Inherited reading-only guidance context' }], source: { kind: 'marp-live-warmup' } },
            },
          })
        }
        const snapshot = observable({
          ...sourceRecord.session.snapshot.getSnapshot(), sessionId: id, running: false,
        })
        const eventSource = observable({ entries: inherited, hasMore: false, revision: inherited.length })
        const modelStore = observable({
          current: { provider: 'synthetic', model: 'test-model' }, groups: [],
          failures: [], status: 'ready', routable: true, pending: null, error: null,
        })
        const session = {
          sessionId: id,
          snapshot,
          eventSource,
          getSnapshot: snapshot.getSnapshot,
          subscribe: snapshot.subscribe,
          workspaceId: sourceRecord.session.workspaceId,
        }
        sessions.set(id, {
          session, modelDirectory: { store: modelStore }, title: '',
          prompts: [...sourceRecord.prompts], agentPreset: sourceRecord.agentPreset,
          forkedFrom: sessionId,
        })
        forks.push({ source: sessionId, child: id })
        return id
      },
      retain(id, options) {
        const record = sessions.get(id)
        if (!record) throw new Error('Unknown session ' + id)
        if (options?.source !== 'gateway') throw new Error('Unexpected retention source')
        let released = false
        return {
          sessionId: id,
          ready: Promise.resolve(),
          binding: { session: record.session, eventSource: record.session.eventSource },
          release() {
            if (released) throw new Error('Released twice')
            released = true
          },
        }
      },
    },
    remote: {
      agentPresets: {
        async list() {
          return {
            ok: true,
            value: {
              presets: [
                { id: 'standard', name: 'Standard mode', description: 'Everyday coding tasks.', isDefault: true },
                { id: 'creator', name: 'Creator mode', description: 'Customize DSH.', isDefault: false },
              ],
            },
          }
        },
        async read(id) {
          const content = id === 'standard'
            ? "- id: agent-instructions\n  name: '@deepseek-ai/dsh-agent-instructions'\n- id: tool-fs\n  name: '@deepseek-ai/dsh-tool-fs'\n- id: tool-pwsh\n  name: '@deepseek-ai/dsh-tool-pwsh'\n"
            : "- id: persona\n  name: '@deepseek-ai/dsh-persona'\n"
          return { ok: true, value: { agentPreset: id, name: id === 'standard' ? 'Standard mode' : 'Creator mode', content } }
        },
      },
      session: {
        async rename({ sessionId, title }) {
          const record = sessions.get(sessionId)
          if (!record) throw new Error('Unknown session')
          record.title = title
          return { ok: true, value: { title, seq: 1 } }
        },
        async prompt({ sessionId, content, mode }) {
          if (mode !== 'queue') throw new Error('Unexpected prompt mode ' + mode)
          const record = sessions.get(sessionId)
          if (!record) throw new Error('Unknown session')
          const text = content.map((block) => block.text).join('\n')
          record.prompts.push(text)
          prompts.push({ sessionId, text })
          const entries = record.session.eventSource.getSnapshot().entries
          const seq = entries.length + 10
          record.session.eventSource.set({
            entries: [...entries, { type: 'event', event: { type: 'user/message', seq, time: seq, data: { content, source: { kind: 'user' } } } }],
            hasMore: false, revision: seq,
          })
          record.session.snapshot.set({ ...record.session.snapshot.getSnapshot(), running: true, blank: false })
          return { ok: true, value: { accepted: true } }
        },
        async cancel({ sessionId }) {
          const record = sessions.get(sessionId)
          if (!record) throw new Error('Unknown session')
          record.cancelled = true
          record.session.snapshot.set({ ...record.session.snapshot.getSnapshot(), running: false })
          return { ok: true, value: { accepted: true } }
        },
      },
    },
    modelDirectories: {
      directoryFor(id) {
        const record = sessions.get(id)
        if (!record) throw new Error('Unknown session for model directory')
        return record.modelDirectory
      },
    },
    workspaces: {
      async archiveSession(id) {
        if (!sessions.has(id)) throw new Error('Unknown session to archive ' + id)
        archived.add(id)
        return { archivedSessionIds: [...archived] }
      },
      async unarchiveSession(id) {
        archived.delete(id)
        return { archivedSessionIds: [...archived] }
      },
    },
    conversation: {
      input: {
        requestDraftInitialization(reference, options = {}) {
          // DSH passes the retained draft binding; the strict test double also
          // accepts its own reference shape for direct unit use.
          const sessionId = reference?.sessionId ?? reference?.session?.sessionId ?? reference?.binding?.session?.sessionId ?? null
          if (!sessionId || !sessions.has(sessionId)) throw new Error('Unknown session for draft initialization')
          draftInitializations.push({
            sessionId,
            prompt: typeof options.prompt === 'string' ? options.prompt : '',
            clearPreviousDraft: options.clearPreviousDraft === true,
            whenDraftExists: options.whenDraftExists ?? null,
          })
          return 'applied'
        },
      },
    },
  }

  const controls = {
    sessions,
    creates,
    prompts,
    draftInitializations,
    archived,
    forks,
    /** Publish an incremental assistant answer without completing the turn. */
    stream(sessionId, text = 'Partial answer') {
      const record = sessions.get(sessionId)
      if (!record) throw new Error('Unknown session')
      const current = record.session.eventSource.getSnapshot().entries.filter((entry) => entry.type !== 'transient')
      const seq = current.at(-1)?.event?.seq ?? 0
      record.session.eventSource.set({
        entries: [...current, { type: 'transient', event: { type: 'assistant/live-chunk', seq: seq + 1, time: seq + 2, data: { attemptId: 'attempt-' + seq, chunk: { type: 'text-delta', text } } } }],
        hasMore: false, revision: seq + 1,
      })
    },
    /** Complete the fake agent turn and persist an assistant text block. */
    complete(sessionId, text = 'Completed by the test agent') {
      const record = sessions.get(sessionId)
      if (!record) throw new Error('Unknown session')
      const current = record.session.eventSource.getSnapshot().entries.filter((entry) => entry.type !== 'transient')
      const seq = (current.at(-1)?.event?.seq ?? 0) + 10
      record.session.eventSource.set({
        entries: [...current, { type: 'event', event: { type: 'assistant/message', seq, time: seq, data: { message: { content: [{ type: 'text', text }] } } } }],
        hasMore: false, revision: seq,
      })
      record.session.snapshot.set({ ...record.session.snapshot.getSnapshot(), running: false })
    },
    fail(sessionId, message = 'Test model error') {
      const record = sessions.get(sessionId)
      record.session.snapshot.set({ ...record.session.snapshot.getSnapshot(), running: false, lastAgentError: message })
    },
    /** A runtime context reminder is logged as user-role context, never as a chat bubble. */
    reminder(sessionId, text = '<system-reminder>private runtime context</system-reminder>') {
      const record = sessions.get(sessionId)
      const entries = record.session.eventSource.getSnapshot().entries
      const seq = (entries.at(-1)?.event?.seq ?? 0) + 1
      record.session.eventSource.set({
        entries: [...entries, { type: 'event', event: { type: 'user/message', seq, time: seq, data: { content: [{ type: 'text', text }], source: { kind: 'runtime-context' } } } }],
        hasMore: false, revision: seq,
      })
    },
  }
  return { bridge, controls }
}

// Read once by the browser harness's route handler and embedded into the page.
if (typeof window !== 'undefined') window.__createMarpTestBridge = createTestBridge
