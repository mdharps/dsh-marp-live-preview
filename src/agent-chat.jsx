import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
const h = React.createElement
const SESSION_REGISTER_ENDPOINT = '/api/marp-preview/session-register'
const SETUP_API_BASE = '/api/marp-preview'
const DECK_AGENT_PRESET = 'standard'

/** Fetch a small read-only setup resource from the plugin Host. */
async function setupRequest(path, { method = 'GET', body } = {}) {
  const headers = body === undefined ? undefined : { 'Content-Type': 'application/json' }
  let response
  try {
    response = await fetch(`${SETUP_API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new Error('Could not reach the Marp preview service.')
  }
  let payload = {}
  try { payload = await response.json() } catch { /* a plain status still gives a useful error */ }
  if (!response.ok || payload?.ok !== true) {
    throw new Error(payload?.message || `Request failed (${response.status}).`)
  }
  return payload
}

/**
 * Read the workspace's instruction-file probe. The Host only reads files;
 * DSH's own agent-instructions loader still owns delivery to the model.
 */
export function useWorkspaceGuidance(workspaceId) {
  const [state, setState] = useState({ status: 'idle', guidance: null, error: '' })
  useEffect(() => {
    if (!workspaceId) {
      setState({ status: 'idle', guidance: null, error: '' })
      return undefined
    }
    let cancelled = false
    setState({ status: 'loading', guidance: null, error: '' })
    const load = async () => {
      try {
        const payload = await setupRequest('/guidance')
        if (cancelled) return
        setState((previous) => {
          if (previous.status === 'ready' && JSON.stringify(previous.guidance) === JSON.stringify(payload.guidance ?? null)) return previous
          return { status: 'ready', guidance: payload.guidance ?? null, error: '' }
        })
      } catch (error) {
        if (cancelled) return
        setState((previous) => previous.status === 'ready'
          ? previous
          : { status: 'error', guidance: null, error: error?.message || String(error) })
      }
    }
    void load()
    const timer = window.setInterval(load, 5000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [workspaceId])
  return state
}

function formatGuidanceBytes(bytes) {
  if (!Number.isFinite(bytes)) return ''
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

/**
 * Choose the preset a new deck chat is created under. Deck chats pin the
 * shipped Standard preset instead of inheriting whatever new-task default is
 * current (for example Creator, or a chat-only mode with no file tools).
 * Reading the declaration lets the panel tell the user when a fallback mode
 * cannot supply file tools or workspace instructions.
 */
async function resolveDeckPreset(remotes) {
  const requested = DECK_AGENT_PRESET
  if (!remotes?.agentPresets?.list) return { id: requested, requested, checked: false, fallback: false }
  try {
    const listed = await remotes.agentPresets.list()
    if (listed?.ok === false) throw new Error(listed.error?.message || 'preset roster unavailable')
    const rows = listed?.value?.presets ?? listed?.presets ?? []
    const standard = rows.find((row) => row.id === requested && !row.broken)
    const chosen = standard ?? rows.find((row) => row.isDefault && !row.broken) ?? rows.find((row) => !row.broken)
    if (!chosen) {
      return { id: requested, requested, checked: true, fallback: false, warning: 'No usable agent mode was found; using the DSH default.' }
    }
    let loadsGuidance = null
    let hasFileTools = null
    try {
      const read = typeof remotes.agentPresets.read === 'function' ? await remotes.agentPresets.read(chosen.id) : null
      if (read?.ok === true) {
        const content = read.value?.content ?? read.content ?? ''
        loadsGuidance = content.includes('@deepseek-ai/dsh-agent-instructions')
        hasFileTools = content.includes('@deepseek-ai/dsh-tool-fs') &&
          (content.includes('@deepseek-ai/dsh-tool-pwsh') || content.includes('@deepseek-ai/dsh-tool-bash'))
      }
    } catch { /* the capability labels are optional */ }
    return {
      id: chosen.id,
      requested,
      checked: true,
      fallback: chosen.id !== requested,
      label: chosen.name || chosen.id,
      loadsGuidance,
      hasFileTools,
      warning: chosen.id !== requested ? `Standard mode is unavailable; using ${chosen.name || chosen.id}.` : '',
    }
  } catch (error) {
    return { id: requested, requested, checked: false, fallback: false, warning: `Could not check agent modes: ${error?.message || error}` }
  }
}

/** Create a Session under the pinned preset, falling back once to the Host default. */
async function createDeckChatSession(sessions, remotes, workspaceId) {
  const choice = await resolveDeckPreset(remotes)
  const request = { workspaceId, sessionId: globalThis.crypto.randomUUID() }
  if (choice.id) request.agentPreset = choice.id
  try {
    const id = await sessions.create(request)
    return { id, preset: choice }
  } catch (error) {
    if (!request.agentPreset) throw error
    // A custom or stripped installation may not offer Standard. Fall back to
    // the Host default using a fresh id, and keep the visible warning.
    const retry = { workspaceId, sessionId: globalThis.crypto.randomUUID() }
    const id = await sessions.create(retry)
    return {
      id,
      preset: {
        ...choice,
        id: undefined,
        fallback: true,
        warning: `Standard mode could not be used (${error?.message || 'the preset was refused'}); using the DSH default.`,
      },
    }
  }
}

/**
 * Tell the Host that this Session belongs to a Marp deck chat, so manifest-based
 * guidance routing applies to its human prompts and nothing else in DSH. The
 * call is lightweight (no model turn) and best-effort: a workspace without a
 * guidance manifest, or a Host build without routing, simply stays untouched.
 * @param {string} sessionId
 */
async function registerDeckSession(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId) return false
  try {
    const response = await fetch(SESSION_REGISTER_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
      credentials: 'same-origin',
      cache: 'no-store',
    })
    return response.ok
  } catch {
    return false
  }
}

/**
 * Each deck owns one ordinary DSH session via ctx.sessions.retain + the real
 * remote.session API. The host agent keeps writable access to the workspace
 * because creating a Marp deck also creates its assets and can update linked
 * decks. Parallelism is therefore independent conversations, not sandboxes.
 * Deck paths are derived from Host-authorized workspace roots.
 */
export function createChatBridge(ctx) {
  const sessions = ctx.get('sessions')
  const remotes = ctx.get('remote')
  const dirs = ctx.get('modelDirectories')
  const conversation = ctx.get('conversation')
  const workspaces = ctx.get('workspaces')
  return { sessions, remotes, dirs, conversation, workspaces }
}

function conversationTitle(path) {
  return `Marp · ${String(path).split(/[\\/]/).pop().replace(/\.md$/i, '')}`.slice(0, 120)
}

function eventSourceRead(eventSource) {
  if (!eventSource) return []
  return eventSource.getSnapshot().entries ?? []
}

/** Minimal, escaping-safe text display for the non-Markdown model responses. */
function receiveMessages(eventSource) {
  if (!eventSource) return []
  const rows = []
  /** @type {Map<string, {id:string,role:string,text:string,time:number,streaming:boolean}>} */
  const streaming = new Map()
  for (const row of eventSourceRead(eventSource)) {
    const event = row.event
    if (!event) continue
    if (row.type === 'transient' && event.type === 'assistant/live-chunk') {
      const chunk = event.data?.chunk
      const id = `live-${event.data?.attemptId ?? event.data?.turn ?? 'stream'}`
      if (!streaming.has(id)) streaming.set(id, { id, role: 'assistant', text: '', time: event.time, streaming: true })
      if (chunk?.type === 'text-delta') streaming.get(id).text += chunk.text ?? ''
    } else if (event.type === 'user/message') {
      // DSH also records runtime-context reminders and skill catalogues as
      // user/message entries. Those are model context, not things the user
      // typed, so the deck transcript shows only genuine human prompts.
      if (event.data?.source?.kind !== 'user') continue
      const text = (event.data?.content ?? []).filter((part) => part?.type === 'text').map((part) => part.text).join('\n')
      if (text.trim()) rows.push({ id: `user-${event.seq}`, role: 'user', text, time: event.time })
    } else if (event.type === 'assistant/message') {
      const text = (event.data?.message?.content ?? event.data?.content ?? []).filter((part) => part?.type === 'text').map((part) => part.text).join('\n')
      if (text.trim()) rows.push({ id: `assistant-${event.seq}`, role: 'assistant', text, time: event.time, interrupted: Boolean(event.data?.interrupted) })
    }
  }
  for (const live of streaming.values()) if (live.text.trim()) rows.push(live)
  return rows
}

/**
 * Wires one ordinary DSH chat to each mapped deck. Switching the deck switches
 * the visible transcript only; the other retainer/session keeps receiving events
 * and running its turn. Unmounting the plugin releases references, not work.
 */
export function useDeckChats(bridge, deck, nativeChat = false) {
  const { sessions, remotes, dirs, conversation } = bridge ?? {}
  const [chats, setChats] = useState({})
  const [tick, setTick] = useState(0)
  const attachedRef = useRef(new Map())
  const adoptedSessionRef = useRef(new Map())
  const adoptedPresetRef = useRef(new Map())
  const deckRef = useRef(deck)
  deckRef.current = deck
  const ready = Boolean(sessions && remotes?.session)
  // The official Conversation owns its incremental transcript subscription.
  // Only the small inline test/no-DSH fallback needs the raw event feed.
  const observeEvents = !nativeChat
  const deckPath = deck?.path
  const notify = useCallback(() => setTick((n) => n + 1), [])

  /**
   * There is one independent ordinary DSH Session per deck the user chats on.
   * Calls are idempotent while creation is pending, so React's effect retries
   * cannot accidentally create a second agent for the same deck.
   */
  const getChat = useCallback((path) => {
    if (!ready || !path) return null
    const known = attachedRef.current.get(path)
    if (known) return known.promise
    const active = deckRef.current?.path === path ? deckRef.current : null
    const chat = {
      path, ready: false, reference: null, session: null, promise: null, error: '',
      deck: active?.workspaceId ? { path, workspaceId: active.workspaceId, relativePath: active.relativePath } : null,
    }
    attachedRef.current.set(path, chat)
    setChats((all) => ({ ...all, [path]: { ...all[path], path, state: 'starting', ready: false, reference: null, error: '' } }))
    chat.promise = (async () => {
      try {
        const workspaceId = chat.deck?.workspaceId
        if (!workspaceId) throw new Error('This deck does not have a workspace for a coding agent.')
        // A New deck conversation may be handed over to its newly created
        // deck so the right-side chat continues the very same Host Session.
        // Otherwise create a unique session rather than reusing the generic
        // blank session: this is what lets two decks have two active agents.
        const adoptedId = adoptedSessionRef.current.get(path)
        let id = adoptedId
        if (!id) {
          const created = await createDeckChatSession(sessions, remotes, workspaceId)
          id = created.id
          chat.presetChoice = created.preset
        } else {
          chat.presetChoice = adoptedPresetRef.current.get(path) ?? null
        }
        if (attachedRef.current.get(path) !== chat) return null
        await registerDeckSession(id)
        const reference = sessions.retain(id, { source: 'gateway', facets: { conversation: true } })
        chat.reference = reference
        await reference.ready
        if (attachedRef.current.get(path) !== chat) {
          reference.release()
          return null
        }
        const session = reference.binding.session
        chat.session = session
        chat.sessionId = id
        const sync = () => {
          const snap = session.getSnapshot()
          const next = {
            path,
            sessionId: id,
            ready: true,
            reference,
            state: snap.running ? 'running' : 'ready',
            running: Boolean(snap.running),
            openState: snap.openState,
            error: snap.promptError?.error?.message || snap.lastAgentError || snap.openError?.message || '',
            title: conversationTitle(path),
            deck: chat.deck,
            preset: chat.presetChoice ?? null,
          }
          setChats((all) => {
            const previous = all[path]
            // The native Conversation renders its own streaming transcript.
            // Session notifications fire for every incremental message update,
            // so keep the surrounding Marp panel still unless a field this
            // component actually displays (ready/running/error/…) changed.
            if (previous?.ready === true && previous.sessionId === id && previous.reference === reference &&
                previous.running === next.running && previous.state === next.state && previous.openState === next.openState &&
                previous.error === next.error && previous.title === next.title && previous.deck === next.deck &&
                previous.preset === next.preset) return all
            return { ...all, [path]: { ...previous, ...next } }
          })
        }
        chat.dispose = session.subscribe(sync)
        if (observeEvents) chat.disposeEvents = session.eventSource.subscribe(notify)
        chat.ready = true
        sync()
        if (!nativeChat && dirs?.directoryFor) {
          try {
            chat.modelDirectory = dirs.directoryFor(id)
            chat.disposeModel = chat.modelDirectory.store.subscribe(notify)
            await chat.modelDirectory.load()
            notify()
          } catch { /* The model caption is optional; chat still works. */ }
        }
        // Metadata is optional: never hold the first prompt behind a title
        // rename or a shared model-catalogue request.
        void remotes.session.rename({ sessionId: id, title: conversationTitle(path) }).catch(() => {})
        return chat
      } catch (error) {
        if (attachedRef.current.get(path) === chat) attachedRef.current.delete(path)
        try { chat.reference?.release() } catch { /* already released */ }
        setChats((all) => ({
          ...all,
          [path]: { ...all[path], path, state: 'error', ready: false, reference: null, error: error?.message || String(error) },
        }))
        return null
      }
    })()
    return chat.promise
  }, [ready, sessions, remotes, dirs, conversation, nativeChat, observeEvents])

  /** Discard a failed start and try a completely fresh Session for this deck. */
  const retry = useCallback((path) => {
    const chat = attachedRef.current.get(path)
    if (chat) {
      try { chat.dispose?.() } catch { /* already disposed */ }
      try { chat.disposeEvents?.() } catch { /* already disposed */ }
      try { chat.disposeModel?.() } catch { /* already disposed */ }
      try { chat.reference?.release?.() } catch { /* already released */ }
    }
    attachedRef.current.delete(path)
    setChats((all) => {
      if (!all[path]) return all
      const next = { ...all }
      delete next[path]
      return next
    })
    return getChat(path)
  }, [getChat])

  // A deck created by the New deck window hands its already-running Session
  // to the right-side chat. Show that conversation at once instead of making
  // the user press Start on a session that already exists.
  useEffect(() => {
    if (!ready || !deckPath) return
    if (adoptedSessionRef.current.has(deckPath)) void getChat(deckPath)
  }, [ready, deckPath, getChat])

  useEffect(() => () => {
    for (const chat of attachedRef.current.values()) {
      chat.dispose?.()
      chat.disposeEvents?.()
      chat.disposeModel?.()
      chat.reference?.release?.()
    }
    attachedRef.current.clear()
  }, [])

  const active = deckPath ? chats[deckPath] ?? { path: deckPath, ready: false, state: 'idle' } : null
  const engine = useMemo(() => {
    const chat = deckPath ? attachedRef.current.get(deckPath) : null
    return chat?.session && !nativeChat ? {
      messages: receiveMessages(chat.session.eventSource),
      snapshot: chat.session.getSnapshot(),
      title: active?.title ?? conversationTitle(deckPath),
      model: chat.modelDirectory?.store.getSnapshot() ?? null,
    } : {
      messages: [],
      snapshot: null,
      title: active?.title ?? (deckPath ? conversationTitle(deckPath) : ''),
      model: null,
    }
  }, [deckPath, tick, active?.ready, active?.running, dirs, nativeChat])

  const ensure = useCallback(async (path) => {
    const chat = await getChat(path)
    return chat?.ready ? chat : null
  }, [getChat])

  /** Create the deck's session lazily — only when the user actually starts a chat. */
  const start = useCallback((path) => (path ? getChat(path) : null), [getChat])

  /**
   * Append the deck reference to the native composer draft. This is ordinary,
   * visible, editable user text; the plugin injects no hidden prompt context.
   */
  const addDeckReference = useCallback(async (path, text) => {
    if (!path || !text) return false
    try {
      const chat = await ensure(path)
      const binding = chat?.reference?.binding
      const input = conversation?.input
      if (!binding || !input || typeof input.requestDraftInitialization !== 'function') return false
      return input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'append' }) === 'applied'
    } catch {
      return false
    }
  }, [ensure, conversation])

  const adoptSession = useCallback((path, sessionId, deckInfo, preset = null) => {
    if (typeof path === 'string' && path && typeof sessionId === 'string' && sessionId) {
      adoptedSessionRef.current.set(path, sessionId)
      if (preset) adoptedPresetRef.current.set(path, preset)
    }
  }, [])

  const prompt = useCallback(async (path, text) => {
    const chat = await ensure(path)
    if (!chat?.session) throw new Error('The coding agent could not start for this deck.')
    const sessionId = chat.session.sessionId
    try {
      const result = await remotes.session.prompt({
        sessionId,
        mode: 'queue',
        requestId: `marp-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
        content: [{ type: 'text', text }],
        clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
      if (result?.ok === false) throw new Error(result.error?.message || result.error?.code || 'The coding agent rejected the prompt.')
      return true
    } catch (error) {
      const message = error?.message || String(error)
      setChats((all) => ({ ...all, [path]: { ...all[path], path, error: message } }))
      throw error
    }
  }, [ensure, remotes])

  const cancel = useCallback(async (path) => {
    const chat = attachedRef.current.get(path)
    if (!chat?.session) return
    const result = await remotes.session.cancel({ sessionId: chat.session.sessionId })
    if (result?.ok === false) throw new Error(result.error?.message || 'Cancellation failed.')
  }, [remotes])

  const dismissError = useCallback((path) => {
    setChats((all) => all[path] ? { ...all, [path]: { ...all[path], error: '' } } : all)
  }, [])

  return {
    sessions: chats,
    active,
    engine,
    available: ready,
    prompt,
    cancel,
    ensure,
    start,
    addDeckReference,
    canReference: typeof conversation?.input?.requestDraftInitialization === 'function',
    adoptSession,
    dismissError,
    retry,
    sync: notify,
  }
}

/**
 * One fresh ordinary DSH Session for the New deck agent-only view. No file is
 * created here: the standard DSH composer owns the conversation and the agent
 * chooses the title and project path from the user's own request. The plugin
 * seeds no instructions; DSH loads the workspace AGENTS.md for the Session.
 * (initialPrompt remains an optional seam for test/no-DSH callers.)
 *
 * Closing the view releases our reference, not the Host session or its work.
 * A newly created deck can adopt this session ID through useDeckChats() so
 * the right-hand deck chat continues the same conversation.
 */
export function useDraftChat(bridge, workspaceId, active, initialPrompt = '') {
  const { sessions, remotes, conversation } = bridge ?? {}
  const promptRef = useRef(initialPrompt)
  promptRef.current = initialPrompt
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({
    ready: false, state: 'idle', running: false, sessionId: null, reference: null,
    workspaceId: null, error: '', settled: 0, preset: null,
  })
  const draftRef = useRef(null)

  useEffect(() => {
    if (!active) return undefined
    if (!sessions) {
      setState({
        ready: false, state: 'error', running: false, sessionId: null, reference: null,
        workspaceId: workspaceId ?? null, error: 'The DSH chat service is not available in this profile.', settled: 0, preset: null,
      })
      return undefined
    }
    if (!workspaceId) {
      setState({
        ready: false, state: 'starting', running: false, sessionId: null, reference: null,
        workspaceId: null, error: '', settled: 0, preset: null,
      })
      return undefined
    }
    let disposed = false
    const draft = {
      workspaceId, reference: null, session: null, sessionId: null,
      settleCount: 0, wasRunning: false, sync: null, dispose: null,
    }
    draftRef.current = draft
    setState({
      ready: false, state: 'starting', running: false, sessionId: null, reference: null,
      workspaceId, error: '', settled: 0, preset: null,
    })
    void (async () => {
      try {
        const created = await createDeckChatSession(sessions, remotes, workspaceId)
        if (disposed || draftRef.current !== draft) return
        const id = created.id
        draft.preset = created.preset
        draft.sessionId = id
        setState((previous) => ({ ...previous, sessionId: id, preset: created.preset, error: '' }))
        await registerDeckSession(id)
        const reference = sessions.retain(id, { source: 'gateway', facets: { conversation: true } })
        draft.reference = reference
        await reference.ready
        if (disposed || draftRef.current !== draft) {
          reference.release()
          return
        }
        const session = reference.binding.session
        draft.session = session
        if (promptRef.current && conversation?.input?.requestDraftInitialization) {
          try {
            conversation.input.requestDraftInitialization(reference.binding, {
              prompt: promptRef.current,
              clearPreviousDraft: true,
            })
          } catch { /* The composer stays usable even if optional seeding is refused. */ }
        }
        const sync = () => {
          if (disposed || draftRef.current !== draft) return
          const snap = session.getSnapshot()
          const running = Boolean(snap.running)
          if (draft.wasRunning && !running) draft.settleCount += 1
          draft.wasRunning = running
          const next = {
            ready: true,
            state: running ? 'running' : 'ready',
            running,
            sessionId: id,
            reference,
            workspaceId,
            error: snap.promptError?.error?.message || snap.lastAgentError || snap.openError?.message || '',
            settled: draft.settleCount,
            preset: draft.preset ?? null,
          }
          setState((previous) => previous.ready === true && previous.sessionId === id && previous.reference === reference &&
            previous.running === next.running && previous.error === next.error && previous.settled === next.settled &&
            previous.workspaceId === next.workspaceId && previous.preset === next.preset ? previous : next)
        }
        draft.sync = sync
        draft.dispose = session.subscribe(sync)
        sync()
      } catch (error) {
        if (disposed || draftRef.current !== draft) {
          try { draft.reference?.release?.() } catch { /* already released */ }
          return
        }
        try { draft.reference?.release?.() } catch { /* already released */ }
        draft.reference = null
        setState({
          ready: false, state: 'error', running: false, sessionId: null, reference: null,
          workspaceId, error: error?.message || String(error), settled: 0, preset: null,
        })
      }
    })()
    return () => {
      disposed = true
      if (draftRef.current === draft) draftRef.current = null
      try { draft.dispose?.() } catch { /* already disposed */ }
      try { draft.reference?.release?.() } catch { /* already released */ }
    }
  }, [active, workspaceId, sessions, remotes, conversation, attempt])

  const retry = useCallback(() => {
    try { draftRef.current?.dispose?.() } catch { /* already disposed */ }
    try { draftRef.current?.reference?.release?.() } catch { /* already released */ }
    draftRef.current = null
    setAttempt((value) => value + 1)
  }, [])

  const reset = useCallback(() => {
    const draft = draftRef.current
    draftRef.current = null
    try { draft?.dispose?.() } catch { /* already disposed */ }
    try { draft?.reference?.release?.() } catch { /* already released */ }
    setState({
      ready: false, state: 'idle', running: false, sessionId: null, reference: null,
      workspaceId: null, error: '', settled: 0, preset: null,
    })
  }, [])

  return { ...state, retry, reset }
}

function ChatMessage({ message }) {
  const text = message.text
  return <article className={`mp-chat-message is-${message.role}`} data-chat-role={message.role}>
    <div className="mp-chat-message-head">{message.role === 'user' ? 'You' : 'Coding agent'}{message.interrupted ? ' · stopped' : message.streaming ? ' · responding' : ''}</div>
    <div className="mp-chat-message-copy">{text}</div>
  </article>
}

export function AgentChat({ chats, deck, engine, onPrompt, onCancel, t, onStart, meta = null }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [follow, setFollow] = useState(true)
  const scroller = useRef(null)
  const session = chats.sessions[deck?.path] ?? chats.active
  const idle = Boolean(deck) && (!session || session.state === 'idle')
  const messages = engine.messages ?? []
  const model = engine.model
  const runningAgents = Object.values(chats.sessions).filter((item) => item?.running).length
  useEffect(() => { if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight }, [messages, follow])
  useEffect(() => { setError('') }, [deck?.path])
  const send = async () => {
    const text = draft.trim()
    if (!text || !deck || sending || idle || session?.running) return
    setError('')
    setSending(true)
    try { await onPrompt(deck.path, text); setDraft('') }
    catch (cause) { setError(cause?.message || String(cause)) }
    finally { setSending(false) }
  }
  return <section className="mp-pane mp-chat-pane" aria-label="Deck agent chat">
    <div className="mp-pane-head">
      <div className="mp-pane-title"><span className="mp-chat-mark" aria-hidden="true">✦</span> Agent chat</div>
      <span className={`mp-agent-state ${session?.running ? 'is-running' : ''}`} aria-live="polite">{session?.running ? 'Working' : session?.ready ? 'Ready' : idle ? (t ? t('agentIdle') : 'Not started') : session?.state === 'error' ? 'Unavailable' : 'New chat'}</span>
    </div>
    <div className="mp-chat-context" title={deck?.path}>{deck ? `Talking to the agent about ${deck.name}` : 'Open a deck to start a focused agent conversation'}{runningAgents > 1 ? ` · ${runningAgents} agents working` : ''}</div>
    {meta}
    {!chats.available && <div className="mp-chat-notice">The DSH chat service is not loaded in this profile.</div>}
    {!deck && <div className="mp-chat-empty"><div className="mp-chat-empty-icon">✦</div><strong>Pick a deck to start</strong><span>Each deck keeps its own conversation. Agents on other decks keep running when you switch.</span></div>}
    {deck && <div className="mp-chat-transcript" ref={scroller} tabIndex={0} aria-label={`Conversation for ${deck.name}`}>
      {idle && !session?.error && <div className="mp-chat-empty mp-chat-idle" role="status">
        <div className="mp-chat-empty-icon">✦</div>
        <strong>{t ? t('agentIdleTitle') : 'Start the deck agent'}</strong>
        <span>{t ? t('agentIdleHint') : 'A Standard-mode DSH chat, created only when you ask. No model turn runs until you send a message.'}</span>
        <button type="button" className="mp-chat-send" onClick={() => { setError(''); onStart?.(deck.path) }}>{t ? t('startDeckChat') : 'Start deck chat'}</button>
      </div>}
      {messages.length === 0 && !idle && !session?.error && <div className="mp-chat-empty"><div className="mp-chat-empty-icon">✦</div><strong>Ask for a change to {deck.name}</strong><span>For example: “Add a worked example after this slide” or “Improve the spacing on the practice grid.”</span><span>Your agent can use the workspace tools. It shares this project with other chats, so concurrent tasks may change the same files.</span></div>}
      {messages.map((message) => <ChatMessage key={message.id} message={message} />)}
      {session?.running && !messages.some((message) => message.streaming) && <div className="mp-chat-thinking" role="status">The agent is thinking or using tools…</div>}
    </div>}
    {session?.error && <div className="mp-chat-notice mp-chat-error" role="alert"><span>{session.error}</span>{!session?.reference && chats.retry && <button type="button" onClick={() => { setError(''); void chats.retry(deck.path) }}>Retry</button>}<button type="button" onClick={() => { setError(''); chats.dismissError(deck.path) }}>Dismiss</button></div>}
    {deck && <form className="mp-chat-compose" onSubmit={(event) => { event.preventDefault(); void send() }}>
      <label className="mp-sr-only" htmlFor="mp-agent-prompt">Message the agent working on {deck.name}</label>
      <textarea id="mp-agent-prompt" aria-label={`Ask the agent about ${deck.name}`} rows={3} value={draft} disabled={!chats.available || idle || Boolean(session?.running)} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send() }
      }} placeholder={idle ? (t ? t('agentIdlePlaceholder') : 'Start the deck agent first…') : session?.running ? 'The agent is working. You can switch to another deck and start a parallel task.' : 'Ask the agent about this deck…'} />
      {error && <div className="mp-chat-error" role="alert">{error}</div>}
      <div className="mp-chat-actions">
        {session?.running ? <button type="button" className="mp-chat-stop" onClick={() => { void onCancel(deck.path).catch((cause) => setError(cause.message)) }}>Stop this agent</button> : <button type="submit" className="mp-chat-send" disabled={!draft.trim() || !chats.available || idle || sending}>{sending ? 'Sending…' : 'Send to agent'}</button>}
        {model?.current ? <span className="mp-chat-model" title="Using the model chosen for this DSH conversation">{model.current.model}</span> : null}
        <span className="mp-chat-shortcut">Enter to send · Shift+Enter for a new line</span>
      </div>
    </form>}
  </section>
}

/**
 * Guidance and controls shown just under a deck chat's context line.
 * The guidance probe is read-only; the repo's AGENTS.md remains the single
 * source of rules. Manifest guidance routing is automatic: no reading-turn
 * opt-in is offered here.
 */
export function ChatSetupBar({
  t, guidanceState, activePreset, staleGuidance, onFreshChat,
  deck, canReference, onReference, checksDeckPath,
}) {
  const [referenceError, setReferenceError] = useState('')
  useEffect(() => { setReferenceError('') }, [deck?.path])
  const guidance = guidanceState?.guidance ?? null
  const files = guidance?.files ?? []
  const label = guidanceState?.status === 'error'
    ? t('guidanceUnavailable')
    : !guidance
      ? t('guidanceChecking')
      : files.length
        ? `${files.map((file) => file.name).join(', ')} · ${formatGuidanceBytes(guidance.totalBytes)}`
        : t('guidanceMissing')

  async function addReference() {
    setReferenceError('')
    const text = deck?.relativePath
      ? `Deck: \`${String(deck.relativePath).replace(/`/g, '')}\``
      : ''
    let added = false
    try { added = await onReference?.(text) } catch { added = false }
    if (!added) setReferenceError(t('referenceDeckFailed'))
  }

  return <div className="mp-chat-setup">
    <details className="mp-chat-guide" data-guidance-state={guidanceState?.status || 'idle'}>
      <summary title={guidance?.projectRoot ? `${t('guidanceRoot')}: ${guidance.projectRoot}` : ''}>
        <span className={`mp-chat-guide-dot ${files.length ? 'is-ok' : 'is-none'}`} aria-hidden="true" />
        <span className="mp-chat-guide-label">{label}</span>
      </summary>
      <div className="mp-chat-guide-body">
        {guidanceState?.status === 'error' && <p className="mp-chat-guide-warn">{guidanceState.error}</p>}
        {files.length > 0 && <ul>
          {files.map((file) => <li key={file.path}>
            <code>{file.relativePath}</code>
            <span>{formatGuidanceBytes(file.bytes)}</span>
          </li>)}
        </ul>}
        {files.length > 0 && activePreset?.loadsGuidance !== false && <p>{t('guidanceDelivery')}</p>}
        {files.length > 0 && activePreset?.loadsGuidance === false && <p className="mp-chat-guide-warn">{t('guidanceModeMissing')}</p>}
        {staleGuidance && <p className="mp-chat-guide-warn">
          {t('guidanceStale')}
          {' '}
          <button type="button" className="mp-chat-inline-action" onClick={onFreshChat}>{t('freshChat')}</button>
        </p>}
      </div>
    </details>
    {activePreset?.loadsGuidance === false && <div className="mp-chat-mode-warning" role="note">{t('guidanceModeMissing')}</div>}
    {activePreset?.hasFileTools === false && <div className="mp-chat-mode-warning" role="note">{t('agentModeNoFileTools')}</div>}
    {activePreset?.warning && <div className="mp-chat-mode-warning" role="note">{activePreset.warning}</div>}
    <div className="mp-chat-setup-actions">
      {activePreset && (activePreset.label || activePreset.id)
        ? <span className="mp-chat-mode-chip" title={t('agentModeTitle')}>{t('agentMode', { mode: activePreset.label || activePreset.id })}</span>
        : null}
      {canReference && deck
        ? <button type="button" className="mp-chat-setup-button" onClick={() => { void addReference() }} title={t('referenceDeckTitle')}>{t('referenceDeck')}</button>
        : null}
    </div>
    {referenceError && <div className="mp-chat-notice mp-chat-error" role="alert">{referenceError}</div>}
    {checksDeckPath ? <DeckChecks deckPath={checksDeckPath} t={t} /> : null}
  </div>
}

/** Repo-owned validation commands (`.marp/checks.json`) run on demand. */
export function DeckChecks({ deckPath, t }) {
  const [manifest, setManifest] = useState({ status: 'loading', configured: false, label: '', checks: [] })
  const [run, setRun] = useState({ status: 'idle' })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setManifest({ status: 'loading', configured: false, label: '', checks: [] })
    setRun({ status: 'idle' })
    setOpen(false)
    setupRequest('/checks').then((payload) => {
      if (cancelled) return
      setManifest({ status: 'ready', configured: Boolean(payload.configured), label: payload.label || '', checks: payload.checks ?? [] })
    }).catch(() => {
      if (!cancelled) setManifest({ status: 'error', configured: false, label: '', checks: [] })
    })
    return () => { cancelled = true }
  }, [deckPath])

  async function runChecks() {
    setOpen(true)
    setRun({ status: 'running' })
    try {
      const payload = await setupRequest('/checks', { method: 'POST', body: { path: deckPath } })
      setRun({ status: 'done', passed: Boolean(payload.passed), results: payload.results ?? [] })
    } catch (error) {
      setRun({ status: 'error', message: error?.message || String(error) })
    }
  }

  if (manifest.status !== 'ready' || !manifest.configured) return null
  const failed = run.status === 'done' ? run.results.filter((result) => !result.ok) : []
  return <details className="mp-chat-checks" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{manifest.label || t('checksHeading')} <span className="mp-chat-checks-count">{manifest.checks.length}</span></summary>
    <div className="mp-chat-checks-body">
      <button type="button" className="mp-chat-setup-button" disabled={run.status === 'running'} onClick={() => { void runChecks() }}>
        {run.status === 'running' ? t('checksRunning') : t('checksRun')}
      </button>
      {run.status === 'done' && <div className={`mp-checks-summary ${run.passed ? 'is-ok' : 'is-fail'}`} role="status">
        {run.passed ? t('checksPassed') : t('checksFailed', { count: failed.length })}
      </div>}
      {run.status === 'error' && <div className="mp-chat-guide-warn" role="alert">{t('checksError', { message: run.message })}</div>}
      {run.status === 'done' && <ul className="mp-checks-list">
        {run.results.map((result) => <li key={result.id} className={result.ok ? 'is-ok' : 'is-fail'}>
          <div className="mp-checks-row">
            <span>{result.label}</span>
            <span>{result.ok ? t('checkPassed') : result.timedOut ? t('checkTimedOut') : t('checkFailed')}</span>
          </div>
          {!result.ok && (result.error || result.stdout || result.stderr) && <details>
            <summary>{t('checksOutput')}</summary>
            <pre>{[result.error, result.stdout, result.stderr].filter(Boolean).join('\n')}</pre>
          </details>}
        </li>)}
      </ul>}
    </div>
  </details>
}
