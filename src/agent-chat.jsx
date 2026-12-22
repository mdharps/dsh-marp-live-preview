import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
const h = React.createElement
const SESSION_WARMUP_ENDPOINT = '/api/marp-preview/session-warmup'

/**
 * Ask the Host to run the plugin-owned readiness turn for one fresh Session.
 * The caller keeps its composer/reference hidden until this resolves: the agent
 * gets the workspace AGENTS.md first, reads and follows it, and only then can
 * the user type. DSH's built-in agent-instructions source supplies the guide;
 * this request only points the agent at it and supplies no slide instructions.
 * @param {string} sessionId
 * @param {string} [failedMessage]
 */
async function prepareAgentForInput(sessionId, failedMessage = '') {
  const response = await fetch(SESSION_WARMUP_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  })
  let payload = {}
  try { payload = await response.json() } catch { /* a plain error status is still useful */ }
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.message || failedMessage || `The agent could not finish reading AGENTS.md (HTTP ${response.status}).`)
  }
  return true
}

/**
 * Use DSH's per-session composer block when the native Conversation can honour
 * it. This keeps the composer inert while the readiness turn streams (and lets
 * the user see/answer any tool approval in the live transcript). Hosts without
 * the block API fall back to withholding the Conversation until readiness.
 * @param {any} conversation
 * @param {string} sessionId
 * @param {string | null} reason
 * @returns {boolean} whether a block was raised or cleared
 */
function setComposerBlock(conversation, sessionId, reason) {
  const blocks = conversation?.blocks
  if (!sessionId || !blocks || typeof blocks.set !== 'function') return false
  try {
    blocks.set(sessionId, reason ? { reason } : undefined)
    return true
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
  return { sessions, remotes, dirs, conversation }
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
export function useDeckChats(bridge, deck, nativeChat = false, labels = {}) {
  const { sessions, remotes, dirs, conversation } = bridge ?? {}
  const [chats, setChats] = useState({})
  const [tick, setTick] = useState(0)
  const attachedRef = useRef(new Map())
  const adoptedSessionRef = useRef(new Map())
  const labelsRef = useRef(labels)
  labelsRef.current = labels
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
    setChats((all) => ({ ...all, [path]: { ...all[path], path, state: 'starting', ready: false, warming: true, reference: null, error: '' } }))
    chat.promise = (async () => {
      try {
        const workspaceId = chat.deck?.workspaceId
        if (!workspaceId) throw new Error('This deck does not have a workspace for a coding agent.')
        // A New deck conversation may be handed over to its newly created
        // deck so the right-side chat continues the very same Host Session.
        // Otherwise create a unique session rather than reusing the generic
        // blank session: this is what lets two decks have two active agents.
        const adoptedId = adoptedSessionRef.current.get(path)
        const id = adoptedId
          ?? await sessions.create({ workspaceId, sessionId: globalThis.crypto.randomUUID() })
        if (attachedRef.current.get(path) !== chat) return null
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
        // New deck already ran this before handing its Session to the deck
        // chat; every other deck chat warms its fresh Session here. Keep the
        // Conversation unmounted until the readiness turn has completed, so
        // the composer cannot accept a prompt (or race AGENTS.md).
        if (!adoptedId) {
          const blockReason = labelsRef.current?.preparing || 'Reading AGENTS.md…'
          chat.composerBlocked = setComposerBlock(conversation, id, blockReason)
          setChats((all) => all[path] ? {
            ...all,
            [path]: {
              ...all[path], path, state: 'warming', ready: false, warming: true,
              reference: chat.composerBlocked ? reference : null, error: '',
            },
          } : all)
          try {
            await prepareAgentForInput(id, labelsRef.current?.failed)
          } catch (error) {
            if (chat.composerBlocked) {
              setComposerBlock(conversation, id, null)
              chat.composerBlocked = false
            }
            if (attachedRef.current.get(path) === chat) attachedRef.current.delete(path)
            try { chat.dispose?.() } catch { /* already disposed */ }
            try { reference.release() } catch { /* already released */ }
            setChats((all) => all[path] ? {
              ...all,
              [path]: {
                ...all[path], path, state: 'error', ready: false, warming: false, reference: null,
                error: error?.message || String(error),
              },
            } : all)
            return null
          }
          if (chat.composerBlocked) {
            setComposerBlock(conversation, id, null)
            chat.composerBlocked = false
          }
          if (attachedRef.current.get(path) !== chat) {
            reference.release()
            return null
          }
        }
        const sync = () => {
          const snap = session.getSnapshot()
          const next = {
            path,
            sessionId: id,
            ready: true,
            warming: false,
            reference,
            state: snap.running ? 'running' : 'ready',
            running: Boolean(snap.running),
            openState: snap.openState,
            error: snap.promptError?.error?.message || snap.lastAgentError || snap.openError?.message || '',
            title: conversationTitle(path),
            deck: chat.deck,
          }
          setChats((all) => {
            const previous = all[path]
            // The native Conversation renders its own streaming transcript.
            // Session notifications fire for every incremental message update,
            // so keep the surrounding Marp panel still unless a field this
            // component actually displays (ready/running/error/…) changed.
            if (previous?.ready === true && previous.sessionId === id && previous.reference === reference && previous.warming === false &&
                previous.running === next.running && previous.state === next.state && previous.openState === next.openState &&
                previous.error === next.error && previous.title === next.title && previous.deck === next.deck) return all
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
          [path]: { ...all[path], path, state: 'error', ready: false, warming: false, reference: null, error: error?.message || String(error) },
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
      if (chat.composerBlocked && chat.sessionId) setComposerBlock(conversation, chat.sessionId, null)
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
  }, [conversation, getChat])

  useEffect(() => {
    if (!ready || !deckPath) return
    void getChat(deckPath)
  }, [ready, deckPath, getChat])

  useEffect(() => () => {
    for (const chat of attachedRef.current.values()) {
      if (chat.composerBlocked && chat.sessionId) setComposerBlock(conversation, chat.sessionId, null)
      chat.dispose?.()
      chat.disposeEvents?.()
      chat.disposeModel?.()
      chat.reference?.release?.()
    }
    attachedRef.current.clear()
  }, [conversation])

  const active = deckPath ? chats[deckPath] ?? { path: deckPath, ready: false } : null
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

  const adoptSession = useCallback((path, sessionId, deckInfo) => {
    if (typeof path === 'string' && path && typeof sessionId === 'string' && sessionId) {
      adoptedSessionRef.current.set(path, sessionId)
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
export function useDraftChat(bridge, workspaceId, active, initialPrompt = '', labels = {}) {
  const { sessions, conversation } = bridge ?? {}
  const promptRef = useRef(initialPrompt)
  promptRef.current = initialPrompt
  const labelsRef = useRef(labels)
  labelsRef.current = labels
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({
    ready: false, warming: false, state: 'idle', running: false, sessionId: null, reference: null,
    workspaceId: null, error: '', settled: 0,
  })
  const draftRef = useRef(null)

  useEffect(() => {
    if (!active) return undefined
    if (!sessions) {
      setState({
        ready: false, warming: false, state: 'error', running: false, sessionId: null, reference: null,
        workspaceId: workspaceId ?? null, error: 'The DSH chat service is not available in this profile.', settled: 0,
      })
      return undefined
    }
    if (!workspaceId) {
      setState({
        ready: false, warming: false, state: 'starting', running: false, sessionId: null, reference: null,
        workspaceId: null, error: '', settled: 0,
      })
      return undefined
    }
    let disposed = false
    const draft = {
      workspaceId, reference: null, session: null, sessionId: null, composerBlocked: false,
      settleCount: 0, wasRunning: false, sync: null, dispose: null,
    }
    draftRef.current = draft
    setState({
      ready: false, warming: false, state: 'starting', running: false, sessionId: null, reference: null,
      workspaceId, error: '', settled: 0,
    })
    void (async () => {
      try {
        const id = await sessions.create({ workspaceId, sessionId: globalThis.crypto.randomUUID() })
        if (disposed || draftRef.current !== draft) return
        draft.sessionId = id
        setState((previous) => ({ ...previous, sessionId: id, state: 'warming', warming: true, error: '' }))
        const reference = sessions.retain(id, { source: 'gateway', facets: { conversation: true } })
        draft.reference = reference
        await reference.ready
        if (disposed || draftRef.current !== draft) {
          reference.release()
          return
        }
        // Keep the composer inert until the agent has received AGENTS.md and
        // finished its readiness turn. The native Conversation can stay mounted
        // with DSH's composer block so progress and any tool approvals remain
        // visible; without the block API the reference stays withheld instead.
        draft.composerBlocked = setComposerBlock(conversation, id, labelsRef.current?.preparing || 'Reading AGENTS.md…')
        setState((previous) => ({
          ...previous, sessionId: id, state: 'warming', warming: true, error: '',
          reference: draft.composerBlocked ? reference : null,
        }))
        try {
          await prepareAgentForInput(id, labelsRef.current?.failed)
        } catch (error) {
          if (draft.composerBlocked) {
            setComposerBlock(conversation, id, null)
            draft.composerBlocked = false
          }
          throw error
        }
        if (draft.composerBlocked) {
          setComposerBlock(conversation, id, null)
          draft.composerBlocked = false
        }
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
            warming: false,
            state: running ? 'running' : 'ready',
            running,
            sessionId: id,
            reference,
            workspaceId,
            error: snap.promptError?.error?.message || snap.lastAgentError || snap.openError?.message || '',
            settled: draft.settleCount,
          }
          setState((previous) => previous.ready === true && previous.sessionId === id && previous.reference === reference &&
            previous.warming === false &&
            previous.running === next.running && previous.error === next.error && previous.settled === next.settled &&
            previous.workspaceId === next.workspaceId ? previous : next)
        }
        draft.sync = sync
        draft.dispose = session.subscribe(sync)
        sync()
      } catch (error) {
        if (draft.composerBlocked && draft.sessionId) {
          setComposerBlock(conversation, draft.sessionId, null)
          draft.composerBlocked = false
        }
        if (disposed || draftRef.current !== draft) {
          try { draft.reference?.release?.() } catch { /* already released */ }
          return
        }
        try { draft.reference?.release?.() } catch { /* already released */ }
        draft.reference = null
        setState({
          ready: false, warming: false, state: 'error', running: false, sessionId: null, reference: null,
          workspaceId, error: error?.message || String(error), settled: 0,
        })
      }
    })()
    return () => {
      disposed = true
      if (draftRef.current === draft) draftRef.current = null
      if (draft.composerBlocked && draft.sessionId) setComposerBlock(conversation, draft.sessionId, null)
      try { draft.dispose?.() } catch { /* already disposed */ }
      try { draft.reference?.release?.() } catch { /* already released */ }
    }
  }, [active, workspaceId, sessions, conversation, attempt])

  const retry = useCallback(() => {
    if (draftRef.current?.composerBlocked && draftRef.current?.sessionId) {
      setComposerBlock(conversation, draftRef.current.sessionId, null)
      draftRef.current.composerBlocked = false
    }
    try { draftRef.current?.dispose?.() } catch { /* already disposed */ }
    try { draftRef.current?.reference?.release?.() } catch { /* already released */ }
    draftRef.current = null
    setAttempt((value) => value + 1)
  }, [conversation])

  const reset = useCallback(() => {
    const draft = draftRef.current
    draftRef.current = null
    if (draft?.composerBlocked && draft?.sessionId) setComposerBlock(conversation, draft.sessionId, null)
    try { draft?.dispose?.() } catch { /* already disposed */ }
    try { draft?.reference?.release?.() } catch { /* already released */ }
    setState({
      ready: false, warming: false, state: 'idle', running: false, sessionId: null, reference: null,
      workspaceId: null, error: '', settled: 0,
    })
  }, [conversation])

  return { ...state, retry, reset }
}

function ChatMessage({ message }) {
  const text = message.text
  return <article className={`mp-chat-message is-${message.role}`} data-chat-role={message.role}>
    <div className="mp-chat-message-head">{message.role === 'user' ? 'You' : 'Coding agent'}{message.interrupted ? ' · stopped' : message.streaming ? ' · responding' : ''}</div>
    <div className="mp-chat-message-copy">{text}</div>
  </article>
}

export function AgentChat({ chats, deck, engine, onPrompt, onCancel, labels = {} }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [follow, setFollow] = useState(true)
  const scroller = useRef(null)
  const session = chats.sessions[deck?.path] ?? chats.active
  const warming = !session?.ready || Boolean(session?.warming)
  const messages = engine.messages ?? []
  const model = engine.model
  const runningAgents = Object.values(chats.sessions).filter((item) => item?.running).length
  useEffect(() => { if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight }, [messages, follow])
  useEffect(() => { setError('') }, [deck?.path])
  const send = async () => {
    const text = draft.trim()
    if (!text || !deck || sending || warming || session?.running) return
    setError('')
    setSending(true)
    try { await onPrompt(deck.path, text); setDraft('') }
    catch (cause) { setError(cause?.message || String(cause)) }
    finally { setSending(false) }
  }
  return <section className="mp-pane mp-chat-pane" aria-label="Deck agent chat">
    <div className="mp-pane-head">
      <div className="mp-pane-title"><span className="mp-chat-mark" aria-hidden="true">✦</span> Agent chat</div>
      <span className={`mp-agent-state ${session?.running ? 'is-running' : ''}`} aria-live="polite">{session?.running ? 'Working' : session?.ready ? 'Ready' : warming ? (labels.preparing || 'Preparing…') : session?.state === 'error' ? 'Unavailable' : 'New chat'}</span>
    </div>
    <div className="mp-chat-context" title={deck?.path}>{deck ? `Talking to the agent about ${deck.name}` : 'Open a deck to start a focused agent conversation'}{runningAgents > 1 ? ` · ${runningAgents} agents working` : ''}</div>
    {!chats.available && <div className="mp-chat-notice">The DSH chat service is not loaded in this profile.</div>}
    {!deck && <div className="mp-chat-empty"><div className="mp-chat-empty-icon">✦</div><strong>Pick a deck to start</strong><span>Each deck keeps its own conversation. Agents on other decks keep running when you switch.</span></div>}
    {deck && <div className="mp-chat-transcript" ref={scroller} tabIndex={0} aria-label={`Conversation for ${deck.name}`}>
      {warming && !session?.error && <div className="mp-chat-empty mp-chat-warming" role="status"><div className="mp-chat-empty-icon">✦</div><strong>{labels.warming || 'Reading AGENTS.md and preparing the agent…'}</strong><span>The composer unlocks once the agent has read and understood the repository guidance.</span></div>}
      {messages.length === 0 && !warming && !session?.error && <div className="mp-chat-empty"><div className="mp-chat-empty-icon">✦</div><strong>Ask for a change to {deck.name}</strong><span>For example: “Add a worked example after this slide” or “Improve the spacing on the practice grid.”</span><span>Your agent can use the workspace tools. It shares this project with other chats, so concurrent tasks may change the same files.</span></div>}
      {messages.map((message) => <ChatMessage key={message.id} message={message} />)}
      {session?.running && !messages.some((message) => message.streaming) && <div className="mp-chat-thinking" role="status">The agent is thinking or using tools…</div>}
    </div>}
    {session?.error && <div className="mp-chat-notice mp-chat-error" role="alert"><span>{session.error}</span>{!session?.reference && chats.retry && <button type="button" onClick={() => { setError(''); void chats.retry(deck.path) }}>{labels.retry || 'Retry'}</button>}<button type="button" onClick={() => { setError(''); chats.dismissError(deck.path) }}>Dismiss</button></div>}
    {deck && <form className="mp-chat-compose" onSubmit={(event) => { event.preventDefault(); void send() }}>
      <label className="mp-sr-only" htmlFor="mp-agent-prompt">Message the agent working on {deck.name}</label>
      <textarea id="mp-agent-prompt" aria-label={`Ask the agent about ${deck.name}`} rows={3} value={draft} disabled={!chats.available || warming || Boolean(session?.running)} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send() }
      }} placeholder={warming ? (labels.warming || 'Reading AGENTS.md and preparing the agent…') : session?.running ? 'The agent is working. You can switch to another deck and start a parallel task.' : 'Ask the agent about this deck…'} />
      {error && <div className="mp-chat-error" role="alert">{error}</div>}
      <div className="mp-chat-actions">
        {session?.running ? <button type="button" className="mp-chat-stop" onClick={() => { void onCancel(deck.path).catch((cause) => setError(cause.message)) }}>Stop this agent</button> : <button type="submit" className="mp-chat-send" disabled={!draft.trim() || !chats.available || warming || sending}>{sending ? 'Sending…' : 'Send to agent'}</button>}
        {model?.current ? <span className="mp-chat-model" title="Using the model chosen for this DSH conversation">{model.current.model}</span> : null}
        <span className="mp-chat-shortcut">Enter to send · Shift+Enter for a new line</span>
      </div>
    </form>}
  </section>
}
