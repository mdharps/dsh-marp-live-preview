import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
const h = React.createElement
const SESSION_CONTEXT_ENDPOINT = '/api/marp-preview/session-context'

/** Tell the Host which deck a native DSH Session's model-only context should name. */
async function rememberDeckSession(sessionId, deck) {
  if (!deck?.path) return
  try {
    await fetch(SESSION_CONTEXT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, path: deck.path }),
    })
  } catch { /* Optional context must never prevent the chat from mounting. */ }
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

function addressee(prompt, deck) {
  return [
    `You are working in the user's Marp deck workspace from the Marp Live editor. The active deck is ${deck.relativePath}.`,
    `For deck-specific work, edit this deck unless the user explicitly asks for another file or a new deck. Change its Markdown or assets according to the user's request and the workspace conventions. Do not edit unrelated decks or overwrite another person's changes.`,
    `For "this slide", use the slide the user explicitly identifies or the most recent user selection, not whatever slide happens to scroll into view.`,
    '', 'User request:', prompt,
  ].join('\n')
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
  const { sessions, remotes, dirs } = bridge ?? {}
  const [chats, setChats] = useState({})
  const [tick, setTick] = useState(0)
  const attachedRef = useRef(new Map())
  const adoptedSessionRef = useRef(new Map())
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
    setChats((all) => ({ ...all, [path]: { ...all[path], path, state: 'starting', ready: false, error: '' } }))
    chat.promise = (async () => {
      try {
        const workspaceId = chat.deck?.workspaceId
        if (!workspaceId) throw new Error('This deck does not have a workspace for a coding agent.')
        // A New deck conversation may be handed over to its newly created
        // deck so the right-side chat continues the very same Host Session.
        // Otherwise create a unique session rather than reusing the generic
        // blank session: this is what lets two decks have two active agents.
        const id = adoptedSessionRef.current.get(path)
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
          }
          setChats((all) => {
            const previous = all[path]
            // The native Conversation renders its own streaming transcript.
            // Session notifications fire for every incremental message update,
            // so keep the surrounding Marp panel still unless a field this
            // component actually displays (ready/running/error/…) changed.
            if (previous?.ready === true && previous.sessionId === id && previous.reference === reference &&
                previous.running === next.running && previous.state === next.state && previous.openState === next.openState &&
                previous.error === next.error && previous.title === next.title && previous.deck === next.deck) return all
            return { ...all, [path]: { ...previous, ...next } }
          })
        }
        chat.dispose = session.subscribe(sync)
        if (observeEvents) chat.disposeEvents = session.eventSource.subscribe(notify)
        if (nativeChat && deckRef.current?.path === path) {
          await rememberDeckSession(id, deckRef.current)
          if (attachedRef.current.get(path) !== chat) return null
        }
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
          [path]: { ...all[path], path, state: 'error', ready: false, error: error?.message || String(error) },
        }))
        return null
      }
    })()
    return chat.promise
  }, [ready, sessions, remotes, dirs, nativeChat, observeEvents])

  useEffect(() => {
    if (!ready || !deckPath) return
    void getChat(deckPath)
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
      if (nativeChat && deckInfo) void rememberDeckSession(sessionId, deckInfo)
    }
  }, [nativeChat])

  const prompt = useCallback(async (path, text) => {
    const chat = await ensure(path)
    if (!chat?.session) throw new Error('The coding agent could not start for this deck.')
    const bound = chat.deck
    const sessionId = chat.session.sessionId
    try {
      const result = await remotes.session.prompt({
        sessionId,
        mode: 'queue',
        requestId: `marp-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
        content: [{ type: 'text', text: bound ? addressee(text, bound) : text }],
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
    sync: notify,
  }
}

/**
 * One fresh ordinary DSH Session for the New deck agent-only view. No file is
 * created here: the standard DSH composer owns the conversation and the agent
 * chooses the title and project path from the user's brief. The optional
 * project prompt is seeded into the standard composer draft (not sent).
 *
 * Closing the view releases our reference, not the Host session or its work.
 * A newly created deck can adopt this session ID through useDeckChats() so
 * the right-hand deck chat continues the same conversation.
 */
export function useDraftChat(bridge, workspaceId, active, initialPrompt = '') {
  const { sessions, conversation } = bridge ?? {}
  const promptRef = useRef(initialPrompt)
  promptRef.current = initialPrompt
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({
    ready: false, state: 'idle', running: false, sessionId: null, reference: null,
    workspaceId: null, error: '', settled: 0,
  })
  const draftRef = useRef(null)

  useEffect(() => {
    if (!active) return undefined
    if (!sessions) {
      setState({
        ready: false, state: 'error', running: false, sessionId: null, reference: null,
        workspaceId: workspaceId ?? null, error: 'The DSH chat service is not available in this profile.', settled: 0,
      })
      return undefined
    }
    if (!workspaceId) {
      setState({
        ready: false, state: 'starting', running: false, sessionId: null, reference: null,
        workspaceId: null, error: '', settled: 0,
      })
      return undefined
    }
    let disposed = false
    const draft = {
      workspaceId, reference: null, session: null, settleCount: 0, wasRunning: false,
      sync: null, dispose: null,
    }
    draftRef.current = draft
    setState({
      ready: false, state: 'starting', running: false, sessionId: null, reference: null,
      workspaceId, error: '', settled: 0,
    })
    void (async () => {
      try {
        const id = await sessions.create({ workspaceId, sessionId: globalThis.crypto.randomUUID() })
        if (disposed || draftRef.current !== draft) return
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
          }
          setState((previous) => previous.ready === true && previous.sessionId === id && previous.reference === reference &&
            previous.running === next.running && previous.error === next.error && previous.settled === next.settled &&
            previous.workspaceId === next.workspaceId ? previous : next)
        }
        draft.sync = sync
        draft.dispose = session.subscribe(sync)
        sync()
      } catch (error) {
        if (disposed || draftRef.current !== draft) return
        try { draft.reference?.release?.() } catch { /* already released */ }
        draft.reference = null
        setState({
          ready: false, state: 'error', running: false, sessionId: null, reference: null,
          workspaceId, error: error?.message || String(error), settled: 0,
        })
      }
    })()
    return () => {
      disposed = true
      if (draftRef.current === draft) draftRef.current = null
      try { draft.dispose?.() } catch { /* already disposed */ }
      try { draft.reference?.release?.() } catch { /* already released */ }
    }
  }, [active, workspaceId, sessions, conversation, attempt])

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
      workspaceId: null, error: '', settled: 0,
    })
  }, [])

  return { ...state, retry, reset }
}

function ChatMessage({ message, deck }) {
  const text = message.role === 'user' && message.text.startsWith("You are working in the user's Marp deck workspace")
    ? message.text.split('\n\nUser request:\n').slice(1).join('\n\nUser request:\n') || message.text
    : message.text
  return <article className={`mp-chat-message is-${message.role}`} data-chat-role={message.role}>
    <div className="mp-chat-message-head">{message.role === 'user' ? 'You' : 'Coding agent'}{message.interrupted ? ' · stopped' : message.streaming ? ' · responding' : ''}</div>
    <div className="mp-chat-message-copy">{text}</div>
  </article>
}

export function AgentChat({ chats, deck, engine, onPrompt, onCancel }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [follow, setFollow] = useState(true)
  const scroller = useRef(null)
  const session = chats.sessions[deck?.path] ?? chats.active
  const messages = engine.messages ?? []
  const model = engine.model
  const runningAgents = Object.values(chats.sessions).filter((item) => item?.running).length
  useEffect(() => { if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight }, [messages, follow])
  useEffect(() => { setError('') }, [deck?.path])
  const send = async () => {
    const text = draft.trim()
    if (!text || !deck || sending || session?.running) return
    setError('')
    setSending(true)
    try { await onPrompt(deck.path, text); setDraft('') }
    catch (cause) { setError(cause?.message || String(cause)) }
    finally { setSending(false) }
  }
  return <section className="mp-pane mp-chat-pane" aria-label="Deck agent chat">
    <div className="mp-pane-head">
      <div className="mp-pane-title"><span className="mp-chat-mark" aria-hidden="true">✦</span> Agent chat</div>
      <span className={`mp-agent-state ${session?.running ? 'is-running' : ''}`} aria-live="polite">{session?.running ? 'Working' : session?.ready ? 'Ready' : session?.state === 'starting' ? 'Starting…' : session?.state === 'error' ? 'Unavailable' : 'New chat'}</span>
    </div>
    <div className="mp-chat-context" title={deck?.path}>{deck ? `Talking to the agent about ${deck.name}` : 'Open a deck to start a focused agent conversation'}{runningAgents > 1 ? ` · ${runningAgents} agents working` : ''}</div>
    {!chats.available && <div className="mp-chat-notice">The DSH chat service is not loaded in this profile.</div>}
    {!deck && <div className="mp-chat-empty"><div className="mp-chat-empty-icon">✦</div><strong>Pick a deck to start</strong><span>Each deck keeps its own conversation. Agents on other decks keep running when you switch.</span></div>}
    {deck && <div className="mp-chat-transcript" ref={scroller} tabIndex={0} aria-label={`Conversation for ${deck.name}`}>
      {messages.length === 0 && !session?.error && <div className="mp-chat-empty"><div className="mp-chat-empty-icon">✦</div><strong>Ask for a change to {deck.name}</strong><span>For example: “Add a worked example after this slide” or “Improve the spacing on the practice grid.”</span><span>Your agent can use the workspace tools. It shares this project with other chats, so concurrent tasks may change the same files.</span></div>}
      {messages.map((message) => <ChatMessage key={message.id} message={message} deck={deck} />)}
      {session?.running && !messages.some((message) => message.streaming) && <div className="mp-chat-thinking" role="status">The agent is thinking or using tools…</div>}
    </div>}
    {session?.error && <div className="mp-chat-notice mp-chat-error" role="alert"><span>{session.error}</span><button type="button" onClick={() => { setError(''); chats.dismissError(deck.path) }}>Dismiss</button></div>}
    {deck && <form className="mp-chat-compose" onSubmit={(event) => { event.preventDefault(); void send() }}>
      <label className="mp-sr-only" htmlFor="mp-agent-prompt">Message the agent working on {deck.name}</label>
      <textarea id="mp-agent-prompt" aria-label={`Ask the agent about ${deck.name}`} rows={3} value={draft} disabled={!chats.available || Boolean(session?.running)} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send() }
      }} placeholder={session?.running ? 'The agent is working. You can switch to another deck and start a parallel task.' : 'Ask the agent about this deck…'} />
      {error && <div className="mp-chat-error" role="alert">{error}</div>}
      <div className="mp-chat-actions">
        {session?.running ? <button type="button" className="mp-chat-stop" onClick={() => { void onCancel(deck.path).catch((cause) => setError(cause.message)) }}>Stop this agent</button> : <button type="submit" className="mp-chat-send" disabled={!draft.trim() || !chats.available || sending}>{sending ? 'Sending…' : 'Send to agent'}</button>}
        {model?.current ? <span className="mp-chat-model" title="Using the model chosen for this DSH conversation">{model.current.model}</span> : null}
        <span className="mp-chat-shortcut">Enter to send · Shift+Enter for a new line</span>
      </div>
    </form>}
  </section>
}
