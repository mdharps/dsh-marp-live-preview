import {
  Fragment,
  createElement as h,
  useCallback,
  useEffect,
  useLayoutEffect,
  memo,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  firstChangedSlide,
  firstContentLineForSlide,
  indentEdit,
  lineColumnAtOffset,
  offsetForLineColumn,
  slideFingerprints,
  slideIndexForLine,
  slideRanges,
  splitLines,
} from '../shared/slides.js'
import { en, NS, zh } from './locales.js'
import { styles } from './styles.js'
import { HIGHLIGHT_THEMES, tokenColor, tokenizeMarkdown } from './markdown-highlight.js'
import {
  AgentChat, ChatSetupBar, createChatBridge, useDeckChats, useDraftChat,
  useStrictGuidancePreference, useWorkspaceGuidance, forgetWorkspaceGuidanceTemplate,
} from './agent-chat.jsx'
import { DeckConversationHost, NewDeckConversationHost } from './native-conversation.jsx'
import { GithubIcon, GithubSyncDialog } from './github-panel.jsx'
import { ExportControl } from './export-menu.jsx'
import { SlideNumberInput } from './slide-number-input.jsx'

export const PANEL_ID = 'marp-preview'
const STORAGE_KEY = 'dsh.marp-live-preview.v1'
const DRAFTS_KEY = 'dsh.marp-live-preview.drafts.v1'
const HOME_KEY = 'dsh.marp-live-preview.home.v1'
const API_BASE = '/api/marp-preview'
const LINE_HEIGHT = 20
const SAVE_DELAY_MS = 700

/**
 * DSH's default-model accessor is deliberately inspected at runtime: these are
 * optional host/client capabilities, not duplicate LLM-provider credentials.
 * All actual prompts go through the same ctx.remote.session API as normal chat.
 */
function chatAdapter(ctx) {
  const sessions = ctx.get('sessions')
  const remote = ctx.get('remote')?.session
  const workspaceRegistry = ctx.get('workspaceRegistry')
  const defaultModel = ctx.get('agentDefaultModel')
  return { sessions, remote, workspaceRegistry, defaultModel }
}

function remoteResult(result) {
  if (result?.ok === true) return result.value
  if (result?.ok === false) {
    const error = result.error ?? result
    throw Object.assign(new Error(error.message || String(error.code || 'The coding agent rejected the request.')), { code: error.code })
  }
  return result
}

function messageText(content) {
  if (!Array.isArray(content)) return ''
  return content.filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n')
}

/** Build a small, display-only transcript from the SDK's durable event window. */
function chatMessagesFromSource(eventSource) {
  if (!eventSource) return []
  const rows = []
  /** @type {Map<string, {role:string,text:string,time:number,streaming:boolean}>} */
  const streams = new Map()
  const entries = eventSource.getSnapshot().entries ?? []
  for (const row of entries) {
    const ev = row.event
    if (!ev) continue
    if (row.type === 'transient' && ev.type === 'assistant/live-chunk') {
      const chunk = ev.data?.chunk
      const key = String(ev.data?.attemptId ?? ev.data?.turn ?? 'stream')
      if (!streams.has(key)) streams.set(key, { role: 'assistant', text: '', time: ev.time, streaming: true })
      if (chunk?.type === 'text-delta') streams.get(key).text += chunk.text ?? ''
      continue
    }
    if (ev.type === 'user/message') {
      const text = messageText(ev.data?.content)
      if (text.trim()) rows.push({ id: `u-${ev.seq}`, role: 'user', text, time: ev.time })
    } else if (ev.type === 'assistant/message') {
      const text = messageText(ev.data?.message?.content ?? ev.data?.content)
      if (text.trim()) rows.push({ id: `a-${ev.seq}`, role: 'assistant', text, time: ev.time, interrupted: Boolean(ev.data?.interrupted) })
    } else if (ev.type === 'assistant/attempt') {
      const text = Array.isArray(ev.data?.stream) ? ev.data.stream.filter((x) => x?.type === 'text-delta' || x?.chunk?.type === 'text-delta').map((x) => x.text ?? x.chunk?.text ?? '').join('') : ''
      if (text.trim()) rows.push({ id: `failed-${ev.seq}`, role: 'assistant', text, time: ev.time, failed: true })
    }
  }
  for (const [key, live] of streams) {
    if (live.text.trim()) rows.push({ id: `live-${key}`, ...live })
  }
  return rows
}

function preferredChatModel(defaults, session) {
  if (!defaults) return undefined
  if (typeof defaults.currentSelection === 'function') return defaults.currentSelection()
  const state = defaults.getSnapshot?.()
  if (state?.selection) return state.selection
  if (state?.provider && state?.model) return state
  return undefined
}

class ApiRequestError extends Error {
  constructor(message, status, code, payload) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
    this.payload = payload
  }
}

async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new ApiRequestError('Could not reach the Marp preview service.', 0, 'network_error', {})
  }

  let payload = null
  try {
    payload = await response.json()
  } catch {
    // A proxy or disconnected Host may not return JSON. The status below still
    // gives the UI a useful error instead of an unhandled parse failure.
  }

  if (!response.ok || payload?.ok !== true) {
    throw new ApiRequestError(
      payload?.message || `Request failed (${response.status}).`,
      response.status,
      payload?.code || 'http_error',
      payload || {},
    )
  }
  return payload
}

function describeError(t, error) {
  switch (error?.code) {
    case 'network_error': return t('errNetwork')
    case 'not_found':
    case 'asset_not_found': return t('errNotFound')
    case 'outside_workspace': return t('errOutsideWorkspace')
    case 'deck_too_large':
    case 'request_too_large': return t('errDeckTooLarge')
    case 'not_markdown': return t('errNotMarkdown')
    case 'missing_path':
    case 'invalid_path': return t('errInvalidPath')
    case 'invalid_content':
    case 'missing_revision': return t('errSaveRequest')
    case 'conflict': return t('errConflict')
    case 'already_exists': return t('errDeckExists')
    case 'render_failed': return error.message || t('errRenderGeneric')
    case 'terminal_unavailable': return t('errTerminalUnavailable')
    default: return t('errUnknown')
  }
}

function formatFileSize(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value < 0) return ''
  if (value < 1024) return `${Math.round(value)} B`
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  return `${(value / (1024 * 1024)).toFixed(2)} MB`
}

function exportFormatLabel(format) {
  if (format === 'pptx') return 'PowerPoint'
  if (format === 'pdf') return 'PDF'
  return 'HTML'
}

function exportActivity(format) {
  if (format === 'pptx') return { title: 'exportingPptx', hint: 'exportWorkingPptxHint' }
  if (format === 'pdf') return { title: 'exportingPdf', hint: 'exportWorkingPdfHint' }
  return { title: 'exportingHtml', hint: 'exportWorkingHtmlHint' }
}

function isWorksheetPdfEntry(entry) {
  return entry?.kind === 'file' && (entry.pdf === true || /\.pdf$/i.test(String(entry.relativePath || entry.name || '')))
}

function worksheetPreviewUrl(entry) {
  const version = `${Math.round(Number(entry.mtimeMs) || 0)}-${Number(entry.size) || 0}`
  return `${API_BASE}/pdf?path=${encodeURIComponent(entry.path)}&v=${encodeURIComponent(version)}#view=FitH`
}

function emptyStore() {
  return {
    version: 1,
    lastDeckPath: null,
    mode: 'split',
    recent: [],
    decks: {},
  }
}

function readStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) return emptyStore()
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object') return emptyStore()
    return {
      ...emptyStore(),
      ...parsed,
      recent: Array.isArray(parsed.recent) ? parsed.recent.filter((item) => typeof item === 'string') : [],
      decks: parsed.decks !== null && typeof parsed.decks === 'object' ? parsed.decks : {},
    }
  } catch {
    return emptyStore()
  }
}

function writeStore(store) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Private browsing or a storage quota failure must not break the editor.
  }
}

function readDrafts() {
  try {
    const raw = window.localStorage.getItem(DRAFTS_KEY)
    if (raw === null) return {}
    const parsed = JSON.parse(raw)
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function writeDrafts(drafts) {
  try {
    if (Object.keys(drafts).length === 0) window.localStorage.removeItem(DRAFTS_KEY)
    else window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts))
  } catch {
    // A full or unavailable storage backend must not break editing. The live
    // in-panel autosave remains the primary persistence path.
  }
}

function readHomeId() {
  try {
    const value = window.localStorage.getItem(HOME_KEY)
    return typeof value === 'string' && value.length > 0 ? value : null
  } catch {
    return null
  }
}

function writeHomeId(id) {
  try {
    if (typeof id === 'string' && id.length > 0) window.localStorage.setItem(HOME_KEY, id)
    else window.localStorage.removeItem(HOME_KEY)
  } catch {
    // Storage is an optional convenience; the Host still holds the selection
    // for this page session if localStorage is unavailable.
  }
}

function stashDraft(path, content, revision) {
  const drafts = readDrafts()
  drafts[path] = { content, revision, updatedAt: Date.now() }
  writeDrafts(drafts)
}

function removeDraft(path) {
  const drafts = readDrafts()
  if (!(path in drafts)) return
  delete drafts[path]
  writeDrafts(drafts)
}

function Icon({ size = 16, children, className, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...props}
    >
      {children}
    </svg>
  )
}

function MarpGlyph({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="2.5" y="4" width="19" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 10.5 10.5 12.5 8 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 14.5H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8 20H16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function DeckIcon({ size = 15, className }) {
  return (
    <Icon size={size} className={className}>
      <rect x="2" y="2.5" width="12" height="9" rx="1.6" />
      <path d="M5.3 14h5.4M8 11.5V14" />
    </Icon>
  )
}

function FilesIcon({ size = 14 }) {
  return (
    <Icon size={size}>
      <path d="M2.2 4.2h4l1.3 1.7h6.3v6.8H2.2z" />
    </Icon>
  )
}

function TerminalIcon({ size = 14 }) {
  return (
    <Icon size={size}>
      <rect x="1.8" y="2.7" width="12.4" height="10.6" rx="1.6" />
      <path d="m4.7 6.2 2.2 2-2.2 2M8.3 10.4h3" />
    </Icon>
  )
}

function PlusIcon({ size = 14 }) {
  return <Icon size={size}><path d="M8 3v10M3 8h10" /></Icon>
}

function ChevronDownIcon({ size = 13 }) {
  return <Icon size={size}><path d="m4 6 4 4 4-4" /></Icon>
}

function ChevronLeftIcon({ size = 16 }) {
  return <Icon size={size}><path d="m9.5 3.5-4.5 4.5 4.5 4.5" /></Icon>
}

function ChevronRightIcon({ size = 16 }) {
  return <Icon size={size}><path d="m6.5 3.5 4.5 4.5-4.5 4.5" /></Icon>
}

function CloseIcon({ size = 14 }) {
  return <Icon size={size}><path d="m4 4 8 8M12 4l-8 8" /></Icon>
}

function SearchIcon({ size = 15 }) {
  return <Icon size={size}><circle cx="7" cy="7" r="4.3" /><path d="m10.2 10.2 3.4 3.4" /></Icon>
}

function CheckIcon({ size = 14 }) {
  return <Icon size={size}><path d="m3 8.5 3.2 3.2L13 4.9" /></Icon>
}

function AlertIcon({ size = 15 }) {
  return (
    <Icon size={size}>
      <path d="M8 2.3 14.1 13H1.9L8 2.3Z" />
      <path d="M8 6.3v3.6" />
      <path d="M8 11.8h.01" strokeWidth="1.8" />
    </Icon>
  )
}

function EditIcon({ size = 14 }) {
  return (
    <Icon size={size}>
      <path d="m9.6 3.4 3 3M3 13l.8-3.2 7.6-7.6 2.4 2.4-7.6 7.6L3 13Z" />
    </Icon>
  )
}

function FollowIcon({ size = 14 }) {
  return (
    <Icon size={size}>
      <path d="M3 8a5 5 0 0 1 8.5-3.6L13 6M13 3v3h-3M13 8a5 5 0 0 1-8.5 3.6L3 10M3 13v-3h3" />
    </Icon>
  )
}

function RefreshIcon({ size = 14 }) {
  return (
    <Icon size={size}>
      <path d="M13 6.2A5.5 5.5 0 1 0 13.4 10" />
      <path d="M13 2.8v3.5H9.5" />
    </Icon>
  )
}

function Spin({ large = false }) {
  return <span className={`mp-spinner${large ? ' mp-spinner-large' : ''}`} aria-hidden="true" />
}

function SaveStatus({ label, kind, errorMessage, onSave, onRetry, saveLabel, retryLabel }) {
  return (
    <div className="mp-save-status" data-state={kind} title={errorMessage || undefined} aria-live="polite">
      <span className="mp-save-dot" aria-hidden="true" />
      <span className="mp-save-label">{label}</span>
      {kind === 'dirty' && (
        <button type="button" className="mp-save-button" onClick={onSave}>{saveLabel}</button>
      )}
      {kind === 'error' && onRetry && (
        <button type="button" className="mp-save-button" onClick={onRetry}>{retryLabel}</button>
      )}
    </div>
  )
}

const GutterLines = memo(function GutterLines({ lineCount, activeStart, activeEnd }) {
  const lines = []
  for (let line = 0; line < lineCount; line += 1) {
    const highlighted = line >= activeStart && line <= activeEnd
    lines.push(
      <div key={line} className={`mp-gutter-line${highlighted ? ' is-active' : ''}`}>{line + 1}</div>,
    )
  }
  return <Fragment>{lines}</Fragment>
})

function HighlightTokens({ source, tokens, palette }) {
  const spans = []
  let position = 0
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token.start < position) continue
    if (token.start > position) {
      spans.push(<span key={`plain-${index}`} style={{ color: palette.plain }}>{source.slice(position, token.start)}</span>)
    }
    spans.push(
      <span key={`token-${index}`} className={`mp-token mp-token-${token.kind.replaceAll('.', '-')}`} data-token-kind={token.kind} style={{ color: tokenColor(token.kind, palette) }}>
        {source.slice(token.start, token.end)}
      </span>,
    )
    position = token.end
  }
  if (position < source.length) spans.push(<span key="plain-end" style={{ color: palette.plain }}>{source.slice(position)}</span>)
  return spans
}

function OpenDeckTray({ t, paths, state, summaries, activePath, activeSlide, activeSlideCount, recent, chatStates, onChange, onClose, onNew, onGithub, githubButtonRef, onExport, exporting }) {
  if (paths.length === 0) return null
  const summaryByPath = new Map(summaries.map((item) => [item.path, item]))
  const catalogByPath = new Map(recent.map((item) => [item.path, item]))
  return (
    <nav className="mp-deck-tray" aria-label={t('openDecksLabel')}>
      <div className="mp-deck-tray-inner">
        <span className="mp-deck-tray-label">{t('openDecksLabel')}</span>
        <div className="mp-deck-tray-list" role="tablist" aria-label={t('openDecksLabel')}>
          {paths.map((path) => {
            const summary = summaryByPath.get(path) ?? catalogByPath.get(path)
            const name = summary?.name ?? state?.[path]?.name ?? catalogByPath.get(path)?.name ?? path.split(/[\\/]/).pop()
            const stored = state?.[path]
            const isActive = path === activePath
            const conflict = stored?.conflict
    const slides = isActive ? activeSlideCount : stored?.slideCount
            return (
              <div key={path} className={`mp-deck-tab${isActive ? ' is-active' : ''}${conflict ? ' has-conflict' : ''}`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  title={`${path}\n${conflict ? t('changedOnDiskBody') : stored?.draft ? t('draftLabelHint') : ''}`}
                  className="mp-deck-tab-select"
                  onClick={() => onChange(path)}
                  onAuxClick={(event) => { if (event.button === 1) onClose(path) }}
                >
                  <span className="mp-deck-tab-name">{name}</span>
                  {conflict ? (
                    <span className="mp-deck-tab-state is-warn">{t('changedOnDiskTitle')}</span>
                  ) : stored?.draft ? (
                    <span className="mp-deck-tab-state is-warn">{t('draftLabel')}</span>
                  ) : slides ? (
                    <span className="mp-deck-tab-state">{slides ? t('slideShort', { current: String(activeSlide + 1), total: String(slides) }) : ''}</span>
                  ) : null}
                  {chatStates?.[path]?.running ? <span className="mp-deck-tab-agent" title="Agent working" aria-label="Agent working">✦</span> : null}
                </button>
                <button
                  type="button"
                  className="mp-deck-tab-close"
                  aria-label={t('closeDeckTab', { name })}
                  title={t('closeDeckTab', { name })}
                  onClick={() => onClose(path)}
                >
                  <CloseIcon size={11} />
                </button>
              </div>
            )
          })}
        </div>
        <button type="button" className="mp-deck-new-button" onClick={onNew} title={t('newDeck')}>
          <PlusIcon size={12} /><span>{t('newDeck')}</span>
        </button>
        <ExportControl t={t} onExport={onExport} exporting={exporting} />
        <button
          ref={githubButtonRef}
          type="button"
          className="mp-deck-github-button"
          onClick={onGithub}
          aria-haspopup="dialog"
          title={t('githubOpenButtonTitle')}
        >
          <GithubIcon size={13} /><span>{t('githubButton')}</span>
        </button>
      </div>
    </nav>
  )
}

function LibraryView({
  t,
  title,
  decks,
  recent,
  loading,
  loaded,
  error,
  openError,
  query,
  onQueryChange,
  onPick,
  onRetry,
  onClose,
  overlay = false,
}) {
  const recentOrder = useMemo(() => new Map(recent.map((item, index) => [item, index])), [recent])
  const sortedDecks = useMemo(() => {
    return [...decks].sort((left, right) => {
      const leftOrder = recentOrder.get(left.path)
      const rightOrder = recentOrder.get(right.path)
      if (leftOrder !== undefined || rightOrder !== undefined) {
        return (leftOrder ?? Number.MAX_SAFE_INTEGER) - (rightOrder ?? Number.MAX_SAFE_INTEGER)
      }
      return left.relativePath.localeCompare(right.relativePath)
    })
  }, [decks, recentOrder])
  const normalizedQuery = query.trim().toLowerCase()
  const filteredDecks = useMemo(() => {
    if (normalizedQuery === '') return sortedDecks
    return sortedDecks.filter((deck) => {
      return `${deck.name} ${deck.relativePath} ${deck.workspaceTitle}`.toLowerCase().includes(normalizedQuery)
    })
  }, [normalizedQuery, sortedDecks])

  const isInitialLoading = loading && decks.length === 0
  const showLoadError = !loading && error && decks.length === 0
  const showEmpty = loaded && !error && decks.length === 0
  const showNoMatches = loaded && decks.length > 0 && filteredDecks.length === 0

  return (
    <div
      className="mp-library"
      role={overlay ? 'dialog' : undefined}
      aria-modal={overlay ? 'true' : undefined}
      aria-label={overlay ? title : undefined}
    >
      <div className="mp-library-head">
        <h2 className="mp-library-title">{title}</h2>
        <span className="mp-library-count">
          {loading ? <Spin /> : loaded ? t('deckCount', { count: String(decks.length) }) : null}
        </span>
        <button
          type="button"
          className="mp-icon-button"
          onClick={onRetry}
          disabled={loading}
          aria-label={t('refreshDecks')}
          title={t('refreshDecks')}
        >
          <RefreshIcon size={14} />
        </button>
        {onClose && (
          <button type="button" className="mp-icon-button" onClick={onClose} aria-label={t('closeLibrary')} title={t('closeLibrary')}>
            <CloseIcon size={15} />
          </button>
        )}
      </div>
      <div className="mp-library-search">
        <div className="mp-search-field">
          <span className="mp-search-icon"><SearchIcon /></span>
          <input
            className="mp-search-input"
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchDecks')}
            autoFocus={overlay}
            spellCheck={false}
          />
          {query !== '' && (
            <button
              type="button"
              className="mp-search-clear"
              onClick={() => onQueryChange('')}
              aria-label={t('clearSearch')}
              title={t('clearSearch')}
            >
              <CloseIcon size={13} />
            </button>
          )}
        </div>
      </div>
      {openError && (
        <div className="mp-library-error" role="alert">
          <AlertIcon size={14} />
          <span>{openError}</span>
        </div>
      )}
      {isInitialLoading && (
        <div className="mp-library-state" role="status" aria-live="polite">
          <Spin large />
          <span>{t('loadingDecks')}</span>
        </div>
      )}
      {showLoadError && (
        <div className="mp-library-state" role="alert">
          <h3 className="mp-library-state-title">{t('couldNotLoadDecks')}</h3>
          <p className="mp-library-state-text">{error}</p>
          <div className="mp-library-state-actions">
            <button type="button" className="mp-primary-button" onClick={onRetry}>{t('retry')}</button>
          </div>
        </div>
      )}
      {showEmpty && (
        <div className="mp-library-state">
          <h3 className="mp-library-state-title">{t('noDecks')}</h3>
          <p className="mp-library-state-text">{t('noDecksHint')}</p>
          <div className="mp-library-state-actions">
            <button type="button" className="mp-quiet-button" onClick={onRetry}>{t('retry')}</button>
          </div>
        </div>
      )}
      {showNoMatches && (
        <div className="mp-library-state">
          <p className="mp-library-state-text">{t('noSearchResults', { query })}</p>
          <button type="button" className="mp-quiet-button" onClick={() => onQueryChange('')}>{t('clearSearch')}</button>
        </div>
      )}
      {!isInitialLoading && !showLoadError && !showEmpty && !showNoMatches && filteredDecks.length > 0 && (
        <DeckFileTree decks={filteredDecks} onPick={onPick} />
      )}
    </div>
  )
}

/** Open the folder branch of each distinct workspace route. Discard the old
 * flat/deep _relativePath prefixes when its leaf file already owns that level. */
function libraryTree(decks) {
  const roots = new Map()
  for (const deck of decks) {
    let root = roots.get(deck.workspaceId)
    if (!root) { root = { name: deck.workspaceTitle, path: deck.workspaceId, folders: new Map(), decks: [] }; roots.set(deck.workspaceId, root) }
    const parts = deck.relativePath.split(/[\\/]/).filter(Boolean)
    if (parts.at(-1) !== deck.name) continue
    let node = root
    for (const part of parts.slice(0, -1)) {
      let folder = node.folders.get(part)
      if (!folder) {
        folder = { name: part, path: `${node.path}/${part}`, folders: new Map(), decks: [] }
        node.folders.set(part, folder)
      }
      node = folder
    }
    node.decks.push(deck)
  }
  return [...roots.values()]
}

function scrubLibraryNodes(nodes, query = '') {
  // Every branch carries the same name/path identity as a file. Discriminate
  // by node type, not presence of `path`, or expanding a folder mistakes it
  // for a deck and passes a non-string path to the picker.
  return [...nodes].flatMap((node) => {
    if (!(node.folders instanceof Map)) return [node]
    const children = scrubLibraryNodes([...node.folders.values(), ...node.decks], query)
    return children.length > 0 ? [{ ...node, expanded: query.trim() !== '', children }] : []
  })
}

function DeckTreeBranch({ node, depth, expanded, onToggle, onPick }) {
  const isFolder = node.folders instanceof Map
  if (isFolder) {
    const opened = expanded.has(node.path)
    return <li className="mp-tree-branch">
      <button type="button" className={`mp-tree-row is-folder${opened ? ' is-open' : ''}`} style={{ paddingLeft: 12 + depth * 16 }} onClick={() => onToggle(node.path)} aria-expanded={opened}>
        <span className="mp-tree-chevron" aria-hidden="true">{opened ? '▾' : '▸'}</span><span className="mp-folder-icon" aria-hidden="true">▰</span><span className="mp-tree-name">{node.name}</span><span className="mp-tree-count">{node.children?.length}</span>
      </button>
      {opened && <ul className="mp-tree-children">{node.children.map((child) => <DeckTreeBranch key={child.id ?? child.path} node={child} depth={depth + 1} expanded={expanded} onToggle={onToggle} onPick={onPick} />)}</ul>}
    </li>
  }
  return <li><button type="button" className="mp-tree-row is-file" style={{ paddingLeft: 38 + depth * 14 }} title={node.path} onClick={() => onPick(node.path)}>
    <span className="mp-file-glyph" aria-hidden="true">◇</span><span className="mp-tree-name">{node.name}</span>{node.slideCount != null && <span className="mp-tree-count">{node.slideCount}</span>}
  </button></li>
}

function DeckExplorer({ t, workspace, entries, truncated, decks, loading, error, loaded, activePath, onRefresh, onPick, onClose }) {
  return <aside className="mp-explorer" aria-label={t('explorerLabel')}>
    <div className="mp-explorer-heading"><span>{t('explorerTitle')}</span><div className="mp-explorer-heading-actions"><button type="button" className="mp-icon-button" aria-label={t('refreshFiles')} title={t('refreshFiles')} disabled={loading} onClick={onRefresh}><RefreshIcon size={13} /></button>{onClose && <button type="button" className="mp-icon-button" aria-label={t('closeFiles')} title={t('closeFiles')} autoFocus onClick={onClose}><CloseIcon size={13} /></button>}</div></div>
    <div className="mp-explorer-scroll">{loaded && !error ? <>
      <ProjectFileTree t={t} workspace={workspace} entries={entries} decks={decks} activePath={activePath} onPick={onPick} />
      {truncated && <span className="mp-explorer-note">{t('explorerTruncated')}</span>}
    </> : loading ? <span className="mp-explorer-note">{t('readingFolders')}</span> : error ? <button type="button" className="mp-explorer-note" onClick={onRefresh}>{t('retryFolders')}</button> : null}</div>
    <div className="mp-explorer-active" title={workspace?.path ?? ''}>{workspace?.path ?? t('noExplorerWorkspace')}</div>
  </aside>
}

function folderPaths(nodes) {
  const result = []
  for (const node of nodes) {
    if (!(node.folders instanceof Map)) continue
    result.push(node.path, ...folderPaths(node.children ?? []))
  }
  return result
}

function DeckFileTree({ decks, onPick }) {
  const roots = useMemo(() => scrubLibraryNodes(libraryTree(decks)), [decks])
  const [expanded, setExpanded] = useState(() => new Set(folderPaths(roots)))
  const knownFolders = useRef(new Set(folderPaths(roots)))
  useEffect(() => {
    const fresh = folderPaths(roots).filter((path) => !knownFolders.current.has(path))
    if (fresh.length === 0) return
    for (const path of fresh) knownFolders.current.add(path)
    setExpanded((previous) => new Set([...previous, ...fresh]))
  }, [roots])
  const isOpen = (node) => expanded.has(node.path)
  const nextExpanded = (path) => setExpanded((previous) => {
    const next = new Set(previous)
    if (next.has(path)) next.delete(path); else next.add(path)
    return next
  })
  return <div className="mp-library-list mp-file-tree" role="tree" aria-label="Deck folders"><ul className="mp-tree-roots">{roots.map((root) => <li key={root.path} className="mp-tree-branch">
    <button type="button" className={`mp-tree-row is-root${isOpen(root) ? ' is-open' : ''}`} aria-expanded={isOpen(root)} onClick={() => nextExpanded(root.path)}>
      <span className="mp-tree-chevron" aria-hidden="true">{isOpen(root) ? '▾' : '▸'}</span><span className="mp-folder-icon" aria-hidden="true">▰</span><strong>{root.name}</strong>
    </button>
    {isOpen(root) && <ul className="mp-tree-children">{root.children.map((node) => <DeckTreeBranch key={node.path ?? node.name} node={node} depth={0} expanded={expanded} onToggle={nextExpanded} onPick={onPick} />)}</ul>}
  </li>)}</ul></div>
}

/** Turn the Host's recursive home-folder listing into a folder/file sibling tree. */
function projectFileTree(workspace, entries) {
  const root = {
    key: '@root', name: workspace?.title || 'Deck home', kind: 'folder', path: workspace?.path || '',
    folders: new Map(), files: [],
  }
  for (const entry of entries) {
    const parts = String(entry.relativePath || '').split('/').filter(Boolean)
    if (parts.length === 0) continue
    let node = root
    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index]
      let folder = node.folders.get(part)
      if (!folder) {
        const relativePath = parts.slice(0, index + 1).join('/')
        folder = {
          key: `folder:${relativePath}`, name: part, kind: 'folder', relativePath,
          folders: new Map(), files: [],
        }
        node.folders.set(part, folder)
      }
      node = folder
    }
    const name = parts[parts.length - 1]
    if (entry.kind === 'folder') {
      let folder = node.folders.get(name)
      if (!folder) {
        folder = {
          key: `folder:${entry.relativePath}`, name, kind: 'folder', relativePath: entry.relativePath,
          folders: new Map(), files: [],
        }
        node.folders.set(name, folder)
      }
      folder.path = entry.path
    } else {
      node.files.push({
        key: `file:${entry.relativePath}`, name, kind: 'file', relativePath: entry.relativePath,
        path: entry.path, markdown: entry.markdown === true,
      })
    }
  }
  const finish = (node) => {
    const folders = [...node.folders.values()].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true })).map(finish)
    const files = [...node.files].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
    return { ...node, children: [...folders, ...files] }
  }
  return finish(root)
}

function activeProjectFolderKeys(root, activePath) {
  const keys = new Set([root.key])
  if (!activePath) return keys
  const visit = (node) => {
    for (const child of node.children) {
      if (child.kind === 'file') {
        if (child.path === activePath) return true
        continue
      }
      if (visit(child)) {
        keys.add(child.key)
        return true
      }
    }
    return false
  }
  visit(root)
  return keys
}

function ProjectTreeBranch({ t, node, depth, expanded, onToggle, onPick, activePath, slideCounts }) {
  if (node.kind === 'folder') {
    const opened = expanded.has(node.key)
    return <li className="mp-tree-branch">
      <button type="button" className={`mp-tree-row is-folder${opened ? ' is-open' : ''}`} style={{ paddingLeft: 12 + depth * 16 }} onClick={() => onToggle(node.key)} aria-expanded={opened} title={node.path || node.name}>
        <span className="mp-tree-chevron" aria-hidden="true">{opened ? '▾' : '▸'}</span><span className="mp-folder-icon" aria-hidden="true">▰</span><span className="mp-tree-name">{node.name}</span><span className="mp-tree-count">{node.children.length}</span>
      </button>
      {opened && <ul className="mp-tree-children">{node.children.map((child) => <ProjectTreeBranch key={child.key} t={t} node={child} depth={depth + 1} expanded={expanded} onToggle={onToggle} onPick={onPick} activePath={activePath} slideCounts={slideCounts} />)}</ul>}
    </li>
  }
  if (!node.markdown) {
    return <li><div className="mp-tree-row is-file is-static" style={{ paddingLeft: 38 + depth * 14 }} title={t('fileNotMarkdown', { name: node.relativePath })}>
      <span className="mp-file-glyph" aria-hidden="true">·</span><span className="mp-tree-name">{node.name}</span>
    </div></li>
  }
  const slideCount = slideCounts.get(node.path)
  return <li><button type="button" className={`mp-tree-row is-file${activePath === node.path ? ' is-current' : ''}`} style={{ paddingLeft: 38 + depth * 14 }} title={node.path} aria-current={activePath === node.path ? 'true' : undefined} onClick={() => onPick(node.path)}>
    <span className="mp-file-glyph" aria-hidden="true">◇</span><span className="mp-tree-name">{node.name}</span>{slideCount != null && <span className="mp-tree-count">{slideCount}</span>}
  </button></li>
}

function ProjectFileTree({ t, workspace, entries, decks, activePath, onPick }) {
  const root = useMemo(() => projectFileTree(workspace, entries), [workspace, entries])
  const slideCounts = useMemo(() => new Map(decks.map((deck) => [deck.path, deck.slideCount])), [decks])
  const activeKeys = useMemo(() => activeProjectFolderKeys(root, activePath), [root, activePath])
  const [expanded, setExpanded] = useState(() => new Set(activeKeys))
  useEffect(() => {
    setExpanded((previous) => {
      let changed = false
      const next = new Set(previous)
      for (const key of activeKeys) {
        if (next.has(key)) continue
        next.add(key)
        changed = true
      }
      return changed ? next : previous
    })
  }, [activeKeys])
  const toggle = (key) => setExpanded((previous) => {
    const next = new Set(previous)
    if (next.has(key)) next.delete(key); else next.add(key)
    return next
  })
  const rootOpened = expanded.has(root.key)
  return <div className="mp-library-list mp-file-tree" role="tree" aria-label={t('explorerLabel')}>
    <ul className="mp-tree-roots"><li key={root.key} className="mp-tree-branch">
      <button type="button" className={`mp-tree-row is-root${rootOpened ? ' is-open' : ''}`} aria-expanded={rootOpened} onClick={() => toggle(root.key)} title={t('explorerRootHint')}>
        <span className="mp-tree-chevron" aria-hidden="true">{rootOpened ? '▾' : '▸'}</span><span className="mp-folder-icon" aria-hidden="true">▰</span><strong>{root.name}</strong><span className="mp-tree-count">{root.children.length}</span>
      </button>
      {rootOpened && <ul className="mp-tree-children">{root.children.map((node) => <ProjectTreeBranch key={node.key} t={t} node={node} depth={0} expanded={expanded} onToggle={toggle} onPick={onPick} activePath={activePath} slideCounts={slideCounts} />)}</ul>}
    </li></ul>
  </div>
}

function HomeChooser({ t, workspaces, home, loading, error, choosingId, inline = false, onChoose, onRefresh, onClose }) {
  const titleId = inline ? 'mp-home-onboarding-title' : 'mp-home-switch-title'
  return (
    <div className={`mp-home-chooser${inline ? ' is-inline' : ''}`}>
      <div className="mp-home-card" role={inline ? undefined : 'dialog'} aria-modal={inline ? undefined : 'true'} aria-labelledby={titleId}>
        <div className="mp-home-head">
          <div className="mp-home-mark" aria-hidden="true"><FilesIcon size={22} /></div>
          <div className="mp-home-heading">
            <h1 id={titleId} className="mp-home-title">{inline ? t('homeChooseTitle') : t('homeSwitchTitle')}</h1>
            <p className="mp-home-subtitle">{inline ? t('homeChooseDescription') : t('homeSwitchDescription')}</p>
          </div>
          {!inline && onClose && (
            <button type="button" className="mp-quiet-button mp-home-close" onClick={onClose}>{t('homeCancel')}</button>
          )}
        </div>
        {error && <div className="mp-home-error" role="alert"><AlertIcon size={15} /><span>{error}</span></div>}
        <div className="mp-home-list-head">
          <span>{t('homeAvailableLabel')}</span>
          <button type="button" className="mp-quiet-button mp-home-refresh" onClick={onRefresh} disabled={loading || choosingId !== null}>
            {loading ? <Spin /> : <RefreshIcon size={13} />} {t('homeRefresh')}
          </button>
        </div>
        {loading && workspaces.length === 0 ? (
          <div className="mp-home-state" role="status"><Spin large /><span>{t('homeLoading')}</span></div>
        ) : workspaces.length === 0 ? (
          <div className="mp-home-state is-empty">
            <strong>{t('homeNoFolders')}</strong>
            <span>{t('homeNoFoldersHint')}</span>
          </div>
        ) : (
          <ul className="mp-home-list" aria-label={t('homeAvailableLabel')}>
            {workspaces.map((workspace) => {
              const current = home?.id === workspace.id
              return (
                <li key={workspace.id} className={`mp-home-option${current ? ' is-current' : ''}`} data-workspace-id={workspace.id}>
                  <span className="mp-home-option-icon" aria-hidden="true"><FilesIcon size={18} /></span>
                  <span className="mp-home-option-copy">
                    <strong>{workspace.title}</strong>
                    <code title={workspace.path}>{workspace.path}</code>
                  </span>
                  {current
                    ? <span className="mp-home-current-badge"><CheckIcon size={13} /> {t('homeCurrentBadge')}</span>
                    : <button type="button" className="mp-primary-button mp-home-use" onClick={() => onChoose(workspace)} disabled={choosingId !== null}>
                      {choosingId === workspace.id ? <Spin /> : null}
                      {t('homeUseFolder')}
                    </button>}
                </li>
              )
            })}
          </ul>
        )}
        {inline
          ? <p className="mp-home-hint">{t('homeChooseHint')}</p>
          : <p className="mp-home-hint">{t('homeSwitchNote')}</p>}
      </div>
    </div>
  )
}

export function MarpPanel({
  t = (key, params = {}) => Object.keys(params).reduce((text, name) => text.replace(`{${name}}`, String(params[name])), en[key] ?? key),
  chatServices,
  SessionProvider,
  renderSlot,
}) {
  const rootRef = useRef(null)
  const textareaRef = useRef(null)
  const gutterRef = useRef(null)
  const highlightRef = useRef(null)
  const iframeRef = useRef(null)
  const pendingFrameRef = useRef(null)
  const iframeReadyRef = useRef(false)
  const frameSyncedRef = useRef(false)
  const deckButtonRef = useRef(null)
  const filesButtonRef = useRef(null)
  const newDeckButtonRef = useRef(null)
  const githubButtonRef = useRef(null)
  const headerRef = useRef(null)
  const contentRef = useRef(null)
  const overlayRef = useRef(null)
  const newDeckOverlayRef = useRef(null)
  const githubOverlayRef = useRef(null)
  const newDeckBaselineRef = useRef(new Set())
  const newDeckBaselinePdfRef = useRef(new Set())
  const newDeckAutoOpenedRef = useRef('')
  const openCreatedNewDeckRef = useRef(null)

  const storeRef = useRef(null)
  if (storeRef.current === null) storeRef.current = readStore()

  const initialMode = ['split', 'source', 'preview'].includes(storeRef.current.mode) ? storeRef.current.mode : 'split'
  const [mode, setMode] = useState(initialMode)
  const [linkedScroll, setLinkedScroll] = useState(true)
  const eventPaintFrame = useRef(null)
  const [deck, setDeck] = useState(null)
  const deckRef = useRef(null)
  const [decks, setDecks] = useState([])
  const [decksLoaded, setDecksLoaded] = useState(false)
  const [decksLoading, setDecksLoading] = useState(false)
  const [decksError, setDecksError] = useState(null)
  const [recentSummaries, setRecentSummaries] = useState([])
  const recentSummarySeqRef = useRef(0)
  const [projectFiles, setProjectFiles] = useState({ workspace: null, entries: [], loaded: false, loading: false, truncated: false, error: null })
  const projectFilesSeqRef = useRef(0)
  const [selectedTabs, setSelectedTabs] = useState(() => (
    Array.isArray(storeRef.current.openDecks) ? storeRef.current.openDecks.filter((item) => typeof item === 'string') : []
  ))
  const [trayStateTick, setTrayStateTick] = useState(0)
  const [codeTheme, setCodeTheme] = useState(() => {
    const body = document.body
    const dark = body.hasAttribute('data-ds-dark-theme') || body.classList.contains('dark') || document.documentElement.getAttribute('data-theme') === 'dark'
    return dark ? 'dark' : 'light'
  })
  const codePalette = HIGHLIGHT_THEMES[codeTheme]
  const codeTokens = useMemo(() => tokenizeMarkdown(deck?.content ?? ''), [deck?.content])
  const openDecksRef = useRef(selectedTabs)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [explorerOpen, setExplorerOpen] = useState(false)
  const [newDeckOpen, setNewDeckOpen] = useState(false)
  const [newDeckCreated, setNewDeckCreated] = useState(null)
  const [newDeckWorksheet, setNewDeckWorksheet] = useState(null)
  const [home, setHome] = useState(null)
  const [homeWorkspaces, setHomeWorkspaces] = useState([])
  const [homeLoading, setHomeLoading] = useState(true)
  const [homeError, setHomeError] = useState('')
  const [homeChooserOpen, setHomeChooserOpen] = useState(false)
  const [choosingHomeId, setChoosingHomeId] = useState(null)
  const [exampleWorking, setExampleWorking] = useState(false)
  const [exampleError, setExampleError] = useState('')
  const [githubOpen, setGithubOpen] = useState(false)
  const [libraryQuery, setLibraryQuery] = useState('')
  const [openError, setOpenError] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [loadingDeck, setLoadingDeck] = useState(false)
  const [loadError, setLoadError] = useState(null)
  const [activeSlide, setActiveSlide] = useState(0)
  const activeSlideRef = useRef(0)
  const cursorSlideRef = useRef(0)
  const lastCursorRef = useRef({ line: 0, column: 0 })
  const [selectionRequest, setSelectionRequest] = useState(null)
  const selectionSeqRef = useRef(0)
  const [renderedHtml, setRenderedHtml] = useState(null)
  const [pendingHtml, setPendingHtml] = useState(null)
  const renderedHtmlRef = useRef(null)
  renderedHtmlRef.current = renderedHtml
  const pendingHtmlRef = useRef(null)
  pendingHtmlRef.current = pendingHtml
  const previewSeqRef = useRef(0)
  // Incremental preview state. `appliedRenderIdRef` names the exact slide/CSS
  // snapshot currently realized by iframeRef. Patches are sent one at a time
  // and only against that id; anything else falls back to a full staged frame.
  const appliedRenderIdRef = useRef('')
  const renderedDeckPathRef = useRef(null)
  const pendingPatchRef = useRef(null)
  const patchInFlightRef = useRef(null)
  const patchSeqRef = useRef(0)
  const patchTimerRef = useRef(0)
  const forceFullRenderRef = useRef(false)
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState(null)
  const [renderNonce, setRenderNonce] = useState(0)
  const renderSeqRef = useRef(0)
  const [saveState, setSaveState] = useState({ status: 'idle', message: '' })
  const [conflict, setConflict] = useState(null)
  const conflictRef = useRef(null)
  const [reloading, setReloading] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const [reloadError, setReloadError] = useState('')
  const [copiedEdits, setCopiedEdits] = useState('')
  const [recoveredDraft, setRecoveredDraft] = useState(null)
  const [externalNotice, setExternalNotice] = useState(false)
  const [terminalOpening, setTerminalOpening] = useState(false)
  const [terminalError, setTerminalError] = useState('')
  const terminalOpeningRef = useRef(false)
  const [exportState, setExportState] = useState({ status: 'idle', format: 'html', message: '', detail: '', result: null })
  const exportInFlightRef = useRef(false)
  const noticeTimerRef = useRef(0)
  const copyTimerRef = useRef(0)
  const saveInFlightRef = useRef(false)
  const savePromiseRef = useRef(null)
  const saveNowRef = useRef(null)
  const adoptDeckRef = useRef(null)
  const openDeckRef = useRef(null)
  const moveEditorToSlideRef = useRef(null)
  const openSeqRef = useRef(0)
  const lastAttemptedPathRef = useRef(null)
  const persistTimerRef = useRef(0)
  const summaryTimerRef = useRef(0)
  const explorerRefreshTimer = useRef(0)
  const openLibraryRef = useRef(null)
  const trayRefreshTimer = useRef(0)

  const persistStore = useCallback(() => {
    writeStore(storeRef.current)
  }, [])

  const chatBridge = useMemo(
    () => (chatServices ? createChatBridge(chatServices()) : window.__MARP_TEST_CHAT__ ?? null),
    [chatServices],
  )
  useEffect(() => {
    const readTheme = () => {
      const html = document.documentElement
      const body = document.body
      const dark = body.hasAttribute('data-ds-dark-theme') || body.classList.contains('dark') || html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark' || html.getAttribute('data-color-scheme') === 'dark'
      setCodeTheme(dark ? 'dark' : 'light')
    }
    readTheme()
    const observer = new MutationObserver(readTheme)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-color-scheme', 'data-ds-dark-theme'] })
    observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-ds-dark-theme'] })
    return () => observer.disconnect()
  }, [])
  const nativeChat = typeof SessionProvider === 'function' && typeof renderSlot === 'function'
  const [strictGuidance, setStrictGuidance] = useStrictGuidancePreference()
  const guidanceState = useWorkspaceGuidance(deck?.workspaceId ?? projectFiles.workspace?.id ?? null)
  const guidanceHash = guidanceState.guidance?.hash || ''
  const warmingLabels = {
    warming: strictGuidance ? t('agentWarming') : t('agentStarting'),
    preparing: strictGuidance ? t('agentPreparing') : t('agentStarting'),
    failed: t('agentWarmupFailed'),
    retry: t('retry'),
  }
  const chats = useDeckChats(chatBridge, deck, nativeChat, warmingLabels, strictGuidance, guidanceHash)
  const newDeckAgent = useDraftChat(
    chatBridge,
    projectFiles.workspace?.id,
    newDeckOpen,
    '',
    { failed: warmingLabels.failed },
    strictGuidance,
    guidanceHash,
  )
  const [sessionGuidanceHashes, setSessionGuidanceHashes] = useState({})
  useEffect(() => {
    if (!guidanceHash) return
    const ids = [chats.active?.sessionId, newDeckAgent.sessionId].filter((id) => typeof id === 'string' && id)
    if (ids.length === 0) return
    setSessionGuidanceHashes((previous) => {
      let changed = false
      const next = { ...previous }
      for (const id of ids) {
        if (!(id in next)) {
          next[id] = guidanceHash
          changed = true
        }
      }
      return changed ? next : previous
    })
  }, [guidanceHash, chats.active?.sessionId, newDeckAgent.sessionId])
  const activeGuidanceBaseline = chats.active?.sessionId ? sessionGuidanceHashes[chats.active.sessionId] : ''
  const staleGuidance = Boolean(guidanceHash && activeGuidanceBaseline && activeGuidanceBaseline !== guidanceHash)

  const schedulePersist = useCallback(() => {
    window.clearTimeout(persistTimerRef.current)
    persistTimerRef.current = window.setTimeout(persistStore, 180)
  }, [persistStore])

  const applyDeck = useCallback((next) => {
    deckRef.current = next
    setDeck(next)
  }, [])

  const rememberCursor = useCallback((path, line, column, slide) => {
    const existing = storeRef.current.decks[path] ?? {}
    storeRef.current.decks[path] = {
      ...existing,
      line,
      column,
      slide,
      updatedAt: Date.now(),
    }
    schedulePersist()
  }, [schedulePersist])

  const syncOpenDeckConflict = useCallback((path, next, message = '') => {
    const stored = storeRef.current.decks[path]
    if (!stored) return
    const openState = storeRef.current.openDecksState?.[path]
    if (openState) {
      storeRef.current.openDecksState[path] = {
        ...openState,
        conflict: next,
        draft: next ? true : Boolean(openState.draft && openState.unsaved),
      }
    }
    storeRef.current.decks[path] = {
      ...stored,
      conflict: next ? true : undefined,
      message: next ? message : undefined,
      updatedAt: Date.now(),
    }
    schedulePersist()
    setTrayStateTick((tick) => tick + 1)
  }, [schedulePersist])

  const changeConflict = useCallback((next) => {
    conflictRef.current = next
    setConflict(next)
    const path = deckRef.current?.path
    if (path) syncOpenDeckConflict(path, next !== null, next?.message ?? '')
  }, [syncOpenDeckConflict])

  const clearConflict = useCallback(() => {
    conflictRef.current = null
    setConflict(null)
    const path = deckRef.current?.path
    if (path) syncOpenDeckConflict(path, false)
    setConfirmReload(false)
  }, [syncOpenDeckConflict])

  const forceLatestTrayRevision = useCallback((path, result) => {
    const tray = storeRef.current.openDecksState?.[path]
    if (!tray) return
    storeRef.current.openDecksState[path] = {
      ...tray,
      fingerprint: slideFingerprints(result.content),
      slideCount: slideRanges(result.content).length,
      conflict: false,
      draft: false,
      unsaved: false,
    }
    persistStore()
    setTrayStateTick((tick) => tick + 1)
  }, [persistStore])

  const loadDeckList = useCallback(async () => {
    setDecksLoading(true)
    setDecksError(null)
    try {
      const result = await apiRequest('/decks')
      const nextDecks = Array.isArray(result.decks) ? result.decks : []
      setDecks(nextDecks)
      setDecksLoaded(true)
      // The preview is scoped to the chosen home folder. Drop stale tabs from
      // older workspaces so the tab strip and explorer agree on one project.
      const allowed = new Set(nextDecks.map((deck) => deck.path))
      const nextTabs = openDecksRef.current.filter((path) => allowed.has(path))
      if (nextTabs.length !== openDecksRef.current.length) {
        openDecksRef.current = nextTabs
        setSelectedTabs(nextTabs)
        storeRef.current.openDecks = nextTabs
        storeRef.current.recent = (storeRef.current.recent ?? []).filter((path) => allowed.has(path))
        persistStore()
        setTrayStateTick((tick) => tick + 1)
      }
    } catch (error) {
      setDecksError(describeError(t, error))
    } finally {
      setDecksLoading(false)
    }
  }, [persistStore, t])

  const loadProjectFiles = useCallback(async () => {
    const seq = ++projectFilesSeqRef.current
    setProjectFiles((current) => ({ ...current, loading: true, error: null }))
    try {
      const result = await apiRequest('/files')
      if (seq !== projectFilesSeqRef.current) return
      setProjectFiles({
        workspace: result.workspace ?? null,
        entries: Array.isArray(result.entries) ? result.entries : [],
        loaded: true,
        loading: false,
        truncated: Boolean(result.truncated),
        error: null,
      })
    } catch (error) {
      if (seq !== projectFilesSeqRef.current) return
      setProjectFiles((current) => ({ ...current, loading: false, error: describeError(t, error) }))
    }
  }, [t])

  const loadRecentSummaries = useCallback(async () => {
    const paths = storeRef.current.recent.slice(0, 8)
    if (paths.length === 0) {
      setRecentSummaries([])
      return
    }
    const seq = ++recentSummarySeqRef.current
    try {
      const result = await apiRequest('/recent', { method: 'POST', body: { paths } })
      if (seq === recentSummarySeqRef.current) {
        setRecentSummaries(Array.isArray(result.decks) ? result.decks : [])
      }
    } catch {
      // The tray is a convenience. Keep the active deck usable if the summary
      // lookup fails; opening the file still uses its normal error handling.
    }
  }, [])

  const beginHomeSession = useCallback(async () => {
    await Promise.all([loadDeckList(), loadProjectFiles(), loadRecentSummaries()])
    const lastPath = storeRef.current.lastDeckPath
    if (typeof lastPath === 'string' && lastPath.length > 0) {
      await openDeckRef.current?.(lastPath, { initial: true })
    } else {
      setInitializing(false)
    }
  }, [loadDeckList, loadProjectFiles, loadRecentSummaries])

  const refreshHomeWorkspaces = useCallback(async () => {
    setHomeLoading(true)
    try {
      const result = await apiRequest('/home')
      setHomeWorkspaces(Array.isArray(result.workspaces) ? result.workspaces : [])
      if (result.home) setHome(result.home)
      setHomeError('')
    } catch (error) {
      setHomeError(t('homeLoadFailed', { message: error?.message || describeError(t, error) }))
    } finally {
      setHomeLoading(false)
    }
  }, [t])

  async function chooseHomeFolder(workspace) {
    if (choosingHomeId !== null) return
    setChoosingHomeId(workspace.id)
    setHomeError('')
    setExampleError('')
    try {
      // Never discard unsaved edits just because the home changed. Try the
      // normal save first and stay in the old home if that cannot complete.
      const current = deckRef.current
      if (current) {
        if (conflictRef.current) {
          setHomeError(t('saveBeforeSwitchFailed'))
          return
        }
        if (current.content !== current.savedContent) {
          const saved = await saveNowRef.current?.()
          const latest = deckRef.current
          if (!saved || !latest || conflictRef.current || latest.content !== latest.savedContent) {
            setHomeError(t('saveBeforeSwitchFailed'))
            return
          }
        }
      }
      const result = await apiRequest('/home', { method: 'POST', body: { workspaceId: workspace.id } })
      writeHomeId(result.home.id)
      // Everything below belongs to the old home: persisted tabs, drafts,
      // recent paths, recovered edits and the open deck. Start the new home
      // from an actually blank store rather than merely hiding old UI.
      window.clearTimeout(persistTimerRef.current)
      window.clearTimeout(trayRefreshTimer.current)
      openSeqRef.current += 1
      renderSeqRef.current += 1
      previewSeqRef.current += 1
      writeStore(emptyStore())
      writeDrafts({})
      storeRef.current = emptyStore()
      openDecksRef.current = []
      setSelectedTabs([])
      setDecks([])
      setDecksLoaded(false)
      setDecksError(null)
      setProjectFiles({ workspace: null, entries: [], loaded: false, loading: false, truncated: false, error: null })
      setRecentSummaries([])
      applyDeck(null)
      conflictRef.current = null
      setConflict(null)
      setRecoveredDraft(null)
      setLoadError(null)
      setOpenError(null)
      setSaveState({ status: 'idle', message: '' })
      setExportState({ status: 'idle', format: 'html', message: '', detail: '', result: null })
      setTerminalError('')
      setExternalNotice(false)
      setRenderedHtml(null)
      setPendingHtml(null)
      resetIncrementalRenderState()
      setLibraryOpen(false)
      setExplorerOpen(false)
      setNewDeckOpen(false)
      setNewDeckCreated(null)
      setNewDeckWorksheet(null)
      newDeckAgent.reset()
      setGithubOpen(false)
      setHomeChooserOpen(false)
      setMode('split')
      setHome(result.home)
      setHomeWorkspaces(Array.isArray(result.workspaces) ? result.workspaces : [])
      setInitializing(true)
      await beginHomeSession()
    } catch (error) {
      setHomeError(t('homeSelectFailed', { message: error?.message || describeError(t, error) }))
    } finally {
      setChoosingHomeId(null)
    }
  }

  async function addExampleDeck() {
    if (exampleWorking || !home) return
    setExampleWorking(true)
    setExampleError('')
    try {
      const result = await apiRequest('/example', { method: 'POST' })
      await Promise.all([loadDeckList(), loadProjectFiles()])
      await openDeckRef.current?.(result.deck.path)
    } catch (error) {
      setExampleError(t('exampleFailed', { message: error?.message || describeError(t, error) }))
    } finally {
      setExampleWorking(false)
    }
  }

  const newDeckWorkspaceId = projectFiles.workspace?.id ?? null
  const adoptDeckSession = chats.adoptSession

  // The New deck button never writes a deck. While its ordinary DSH Session
  // runs, a completed turn refreshes the real library and tree; a new file
  // the agent created is then offered as an Open action and that same Host
  // session is handed over to the deck's right-side chat.
  useEffect(() => {
    if (!newDeckOpen || !newDeckAgent.ready || newDeckAgent.settled === 0) return
    void Promise.all([loadDeckList(), loadProjectFiles()])
  }, [newDeckOpen, newDeckAgent.ready, newDeckAgent.settled, loadDeckList, loadProjectFiles])

  // Poll the real workspace while the coding agent works, not only after its
  // turn settles. A new .md deck is auto-opened as soon as it appears, and a
  // worksheet PDF starts the live PDF preview while the agent is still running.
  useEffect(() => {
    if (!newDeckOpen || !newDeckAgent.ready || !newDeckWorkspaceId) return undefined
    const refresh = () => { void Promise.all([loadDeckList(), loadProjectFiles()]) }
    refresh()
    const timer = window.setInterval(refresh, 650)
    return () => window.clearInterval(timer)
  }, [newDeckOpen, newDeckAgent.ready, newDeckAgent.sessionId, newDeckWorkspaceId, loadDeckList, loadProjectFiles])

  useEffect(() => {
    if (!newDeckOpen || !newDeckAgent.ready || !newDeckAgent.sessionId || !newDeckWorkspaceId) return
    const baseline = newDeckBaselineRef.current
    const created = decks
      .filter((item) => item.workspaceId === newDeckWorkspaceId && !baseline.has(item.path))
      .sort((left, right) => (right.mtimeMs ?? 0) - (left.mtimeMs ?? 0))[0]
    if (!created) return
    if (newDeckAutoOpenedRef.current === created.path) return
    newDeckAutoOpenedRef.current = created.path
    adoptDeckSession(created.path, newDeckAgent.sessionId, created, newDeckAgent.preset)
    setNewDeckCreated((previous) => (previous?.path === created.path ? previous : created))
    void openCreatedNewDeckRef.current?.(created)
  }, [newDeckOpen, newDeckAgent.ready, newDeckAgent.sessionId, newDeckWorkspaceId, decks, adoptDeckSession])

  useEffect(() => {
    if (!newDeckOpen || !newDeckAgent.ready || !newDeckWorkspaceId) return
    if (projectFiles.workspace?.id !== newDeckWorkspaceId) return
    const baseline = newDeckBaselinePdfRef.current
    const pdfs = projectFiles.entries
      .filter((entry) => isWorksheetPdfEntry(entry) && !baseline.has(entry.path))
      .sort((left, right) => ((right.mtimeMs ?? 0) - (left.mtimeMs ?? 0)) || String(right.path).localeCompare(String(left.path)))
    if (pdfs.length === 0) {
      setNewDeckWorksheet((previous) => previous && !projectFiles.entries.some((entry) => entry.path === previous.path) ? null : previous)
      return
    }
    const latest = pdfs[0]
    setNewDeckWorksheet((previous) => previous && previous.path === latest.path &&
      previous.mtimeMs === latest.mtimeMs && previous.size === latest.size
      ? previous
      : { path: latest.path, relativePath: latest.relativePath, name: latest.name, size: latest.size ?? 0, mtimeMs: latest.mtimeMs ?? 0 })
  }, [newDeckOpen, newDeckAgent.ready, newDeckWorkspaceId, projectFiles.entries, projectFiles.workspace?.id])

  const refreshRecentSummariesSoon = useCallback(() => {
    window.clearTimeout(trayRefreshTimer.current)
    trayRefreshTimer.current = window.setTimeout(() => { void loadRecentSummaries() }, 320)
  }, [loadRecentSummaries])

  const rememberOpenDeck = useCallback((path) => {
    if (!path || openDecksRef.current.includes(path)) return
    const next = [...openDecksRef.current, path].slice(-6)
    openDecksRef.current = next
    setSelectedTabs(next)
    storeRef.current.openDecks = next
    persistStore()
    setTrayStateTick((tick) => tick + 1)
  }, [persistStore])

  const removeOpenDeck = useCallback((path) => {
    const next = openDecksRef.current.filter((item) => item !== path)
    openDecksRef.current = next
    setSelectedTabs(next)
    storeRef.current.openDecks = next
    persistStore()
    setTrayStateTick((tick) => tick + 1)
  }, [persistStore])

  const scrollToSlide = useCallback((index, smooth = false) => {
    const frame = iframeRef.current
    if (!frame || !iframeReadyRef.current) return
    frame.contentWindow?.postMessage({
      source: 'dsh-marp-live-preview',
      type: 'scroll',
      index,
      smooth: smooth !== false,
    }, '*')
  }, [])

  const sendFrameTheme = useCallback((targetFrame = null) => {
    const frame = targetFrame ?? iframeRef.current
    const currentRoot = rootRef.current
    if (!frame || !currentRoot || !frame.contentWindow) return
    const computed = window.getComputedStyle(currentRoot)
    const body = document.body
    const html = document.documentElement
    const dark = body.hasAttribute('data-ds-dark-theme') || body.classList.contains('dark') ||
      html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark' ||
      html.getAttribute('data-color-scheme') === 'dark'
    const stage = typeof frame.closest === 'function' ? frame.closest('.mp-preview-stage') : null
    const stageBackground = stage ? window.getComputedStyle(stage).backgroundColor : ''
    const background = stageBackground && stageBackground !== 'rgba(0, 0, 0, 0)'
      ? stageBackground
      : computed.getPropertyValue('--dsw-alias-bg-base').trim()
    frame.contentWindow.postMessage({
      source: 'dsh-marp-live-preview',
      type: 'configure',
      accent: computed.getPropertyValue('--dsw-alias-brand-primary').trim(),
      border: computed.getPropertyValue('--dsw-alias-border-l2').trim(),
      background,
      colorScheme: dark ? 'dark' : 'light',
    }, '*')
  }, [])

  const updateCursorFromEditor = useCallback((value, offset) => {
    const current = deckRef.current
    if (!current) return
    const { line, column } = lineColumnAtOffset(value, offset)
    const ranges = slideRanges(value)
    const slide = slideIndexForLine(ranges, line)
    lastCursorRef.current = { line, column }
    cursorSlideRef.current = slide
    rememberCursor(current.path, line, column, slide)
    if (linkedScroll && slide !== activeSlideRef.current) {
      activeSlideRef.current = slide
      setActiveSlide(slide)
      scrollToSlide(slide, false)
    }
    if (summaryTimerRef.current && deckRef.current?.path === current.path) {
      window.clearTimeout(summaryTimerRef.current)
      summaryTimerRef.current = window.setTimeout(() => summarizeOpenDeckRef.current?.(), 100)
    }
  }, [rememberCursor, scrollToSlide, linkedScroll])

  const adoptDeck = useCallback((raw, { focus = false } = {}) => {
    const stored = storeRef.current.decks[raw.path] ?? {}
    const draft = readDrafts()[raw.path]
    const returningToDraft = draft && typeof draft.content === 'string' && draft.content !== raw.content
    const afterFingerprints = slideFingerprints(raw.content)
    const ranges = slideRanges(raw.content)
    const changed = stored.fingerprints ? firstChangedSlide(stored.fingerprints, afterFingerprints) : -1
    let targetLine = stored.line ?? 0
    let targetColumn = stored.column ?? 0
    let targetSlide = slideIndexForLine(ranges, targetLine)
    if (returningToDraft && changed < 0) {
      targetSlide = slideIndexForLine(ranges, stored.line ?? 0)
    } else if (changed >= 0) {
      targetSlide = Math.min(changed, Math.max(0, ranges.length - 1))
      targetLine = firstContentLineForSlide(raw.content, targetSlide)
      targetColumn = 0
    }
    const lineCount = splitLines(raw.content).length
    targetLine = Math.max(0, Math.min(targetLine, lineCount - 1))
    targetColumn = Math.max(0, targetColumn)
    targetSlide = slideIndexForLine(ranges, targetLine)

    const next = returningToDraft
      ? {
        ...raw,
        savedContent: raw.content,
        content: draft.content,
        revision: draft.revision || raw.revision,
      }
      : { ...raw, savedContent: raw.content }
    conflictRef.current = returningToDraft
      ? { message: en.changedOnDiskBody, revision: raw.revision, mtimeMs: raw.mtimeMs }
      : null
    applyDeck(next)
    lastCursorRef.current = { line: targetLine, column: targetColumn }
    cursorSlideRef.current = targetSlide
    activeSlideRef.current = targetSlide
    setActiveSlide(targetSlide)
    setConfirmReload(false)
    setConflict(conflictRef.current)
    setTrayStateTick((tick) => tick + 1)
    setReloadError('')
    setCopiedEdits('')
    setSelectionRequest({
      id: ++selectionSeqRef.current,
      path: next.path,
      line: targetLine,
      column: targetColumn,
      start: offsetForLineColumn(next.content, targetLine, targetColumn),
      end: offsetForLineColumn(next.content, targetLine, targetColumn),
      focus,
      scroll: true,
    })
      storeRef.current.decks[raw.path] = {
      ...stored,
      line: targetLine,
      column: targetColumn,
      slide: targetSlide,
      fingerprints: afterFingerprints,
      updatedAt: Date.now(),
      ...(returningToDraft ? { conflict: true, message: en.changedOnDiskBody } : { conflict: undefined, message: undefined }),
    }
    schedulePersist()
    return next
  }, [applyDeck, schedulePersist])

  adoptDeckRef.current = adoptDeck

  const openDeck = useCallback(async (requestedPath, { initial = false } = {}) => {
    const request = ++openSeqRef.current
    lastAttemptedPathRef.current = requestedPath
    setLoadingDeck(true)
    setOpenError(null)
    if (!initial) setLoadError(null)
    try {
      const result = await apiRequest(`/deck?path=${encodeURIComponent(requestedPath)}`)
      if (request !== openSeqRef.current) return
      const raw = result.deck
      const stored = storeRef.current.decks[raw.path] ?? null
      storeRef.current.lastDeckPath = raw.path
      storeRef.current.recent = [
        raw.path,
        ...(storeRef.current.recent ?? []).filter((item) => item !== raw.path),
      ].slice(0, 40)
      const next = adoptDeck(raw, { focus: true })
      const drafts = readDrafts()
      const draft = drafts[raw.path]
      if (draft && typeof draft.content === 'string' && draft.content !== raw.content) {
        setRecoveredDraft({ ...draft, path: raw.path })
      } else {
        if (draft) removeDraft(raw.path)
        setRecoveredDraft(null)
      }
      // adoptDeck has already selected the stored conflict or cleared it
      // when a draft was restored directly into the editor.
      conflictRef.current = next.content !== next.savedContent ? conflictRef.current : null
      setConfirmReload(false)
      setSaveState({ status: 'idle' })
    setRenderError(null)
    setRenderedHtml(null)
    setPendingHtml(null)
    resetIncrementalRenderState()
    iframeReadyRef.current = false
      renderSeqRef.current += 1
      setRenderNonce((nonce) => nonce + 1)
      setRendering(true)
      setPendingHtml(null)
      setLibraryOpen(false)
      setExplorerOpen(false)
      setLibraryQuery('')
      setLoadError(null)
      setInitializing(false)
      storeRef.current.decks[next.path] = {
        ...(stored ?? {}),
        ...(storeRef.current.decks[next.path] ?? {}),
      }
      persistStore()
      rememberOpenDeck(raw.path)
      const trayEntry = storeRef.current.openDecksState?.[raw.path]
      if (trayEntry && next.content !== next.savedContent) {
        storeRef.current.openDecksState[raw.path] = {
        ...trayEntry,
        conflict: true,
        draft: true,
        changedSlide: firstChangedSlide(trayEntry.fingerprint, slideFingerprints(next.content)),
          unsaved: true,
          slideCount: slideRanges(raw.content).length,
        }
        persistStore()
      }
      refreshRecentSummariesSoon()
    } catch (error) {
      if (request !== openSeqRef.current) return
      if (initial) {
        setInitializing(false)
        if (error.status === 404 || error.status === 403) {
          storeRef.current.lastDeckPath = null
          persistStore()
          applyDeck(null)
          setLoadError(null)
        } else {
          setLoadError(describeError(t, error))
        }
      } else {
        setOpenError(describeError(t, error))
        if (!decksLoaded && !decksLoading) void loadDeckList()
      }
    } finally {
      if (request === openSeqRef.current) setLoadingDeck(false)
    }
  }, [adoptDeck, applyDeck, clearConflict, decksLoaded, decksLoading, loadDeckList, persistStore, refreshRecentSummariesSoon, t])

  openDeckRef.current = openDeck

  const saveNow = useCallback(async () => {
    const current = deckRef.current
    if (!current) return true
    if (conflictRef.current) return false
    if (current.content === current.savedContent) return true
    if (savePromiseRef.current) {
      await savePromiseRef.current
      const latest = deckRef.current
      if (!latest) return true
      if (conflictRef.current) return false
      if (latest.content === latest.savedContent) return true
      return saveNowRef.current ? saveNowRef.current() : false
    }

    const contentToSave = current.content
    const expectedRevision = current.revision
    setSaveState({ status: 'saving' })
    saveInFlightRef.current = true
    const promise = (async () => {
      try {
        const result = await apiRequest('/save', {
          method: 'POST',
          body: {
            path: current.path,
            content: contentToSave,
            expectedRevision,
          },
        })
        const latest = deckRef.current
        if (latest !== null && latest.path === current.path) {
          applyDeck({
            ...latest,
            revision: result.revision,
            mtimeMs: result.mtimeMs,
            savedContent: contentToSave,
          })
          const stored = storeRef.current.decks[current.path] ?? {}
    storeRef.current.decks[current.path] = {
            ...stored,
            fingerprints: slideFingerprints(contentToSave),
            updatedAt: Date.now(),
          }
          persistStore()
          summarizeOpenDeck()
          refreshRecentSummariesSoon()
          removeDraft(current.path)
          setRecoveredDraft((draft) => (draft?.path === current.path ? null : draft))
        }
        setSaveState({ status: 'saved' })
        return true
      } catch (error) {
        if (error?.status === 409) {
          const nextConflict = {
            message: describeError(t, error),
            revision: error.payload?.revision ?? '',
            mtimeMs: error.payload?.mtimeMs ?? 0,
          }
          changeConflict(nextConflict)
          setSaveState({ status: 'error', message: nextConflict.message })
        } else {
          setSaveState({ status: 'error', message: describeError(t, error) })
        }
        return false
      }
    })()
    savePromiseRef.current = promise
    try {
      return await promise
    } finally {
      if (savePromiseRef.current === promise) {
        savePromiseRef.current = null
        saveInFlightRef.current = false
      }
    }
  }, [applyDeck, changeConflict, persistStore, refreshRecentSummariesSoon, t])

  saveNowRef.current = saveNow

  const reloadFromDisk = useCallback(async () => {
    const current = deckRef.current
    if (!current) return
    setReloading(true)
    setReloadError('')
    try {
      const result = await apiRequest(`/deck?path=${encodeURIComponent(current.path)}`)
      if (deckRef.current?.path !== current.path) return
      // A reload is explicitly a request to adopt the disk version. Do not let
      // adoptDeck read the old recovery draft back in as a conflict; the draft
      // can already have been replaced by a forced save attempt since it was
      // initially written.
      const staleDraft = readDrafts()[result.deck.path]
      if (staleDraft && staleDraft.content !== result.deck.content) removeDraft(result.deck.path)
      const next = adoptDeckRef.current?.(result.deck, { focus: true })
      if (next === undefined) return
      clearConflict()
      setConfirmReload(false)
      setReloadError('')
      removeDraft(current.path)
      setRecoveredDraft((draft) => (draft?.path === current.path ? null : draft))
      forceLatestTrayRevision(current.path, result.deck)
      setSaveState({ status: 'idle' })
    setRenderError(null)
    setRenderedHtml(null)
    setPendingHtml(null)
    resetIncrementalRenderState()
    iframeReadyRef.current = false
      renderSeqRef.current += 1
      setRenderNonce((nonce) => nonce + 1)
    } catch (error) {
      setReloadError(`${t('reloadFailed')}: ${describeError(t, error)}`)
    } finally {
      setReloading(false)
    }
  }, [clearConflict, forceLatestTrayRevision, t])

  useEffect(() => {
    // Keep the topbar readOnly state in step with stored tray recovery state.
    setConflict((currentConflict) => {
      if (!currentConflict && conflictRef.current) return null
      return currentConflict
    })
  }, [trayStateTick])

  function changeMode(next) {
    if (next === mode) return
    if (next !== 'preview' && mode === 'preview' && deckRef.current) {
      const cursor = lastCursorRef.current
      const current = deckRef.current
      const start = offsetForLineColumn(current.content, cursor.line, cursor.column)
      setSelectionRequest({
        id: ++selectionSeqRef.current,
        path: current.path,
        line: cursor.line,
        column: cursor.column,
        start,
        end: start,
        focus: true,
        scroll: true,
      })
    }
    setMode(next)
    storeRef.current.mode = next
    schedulePersist()
  }

  // Used by the slide buttons and by a scroll gesture that has settled on a
  // new slide. It moves the preview and source cursor together, without
  // stealing focus from whichever control or chat field the user is using.
  const goToSlide = useCallback((index) => {
    moveEditorToSlideRef.current?.(index, { focus: false })
  }, [])

  const moveEditorToSlide = useCallback((index, options = {}) => {
    const current = deckRef.current
    if (!current) return
    const focus = options.focus !== false
    const fromPreviewScroll = options.fromPreviewScroll === true
    const ranges = slideRanges(current.content)
    const next = Math.max(0, Math.min(index, Math.max(0, ranges.length - 1)))
    const line = firstContentLineForSlide(current.content, next)
    const start = offsetForLineColumn(current.content, line, 0)
    lastCursorRef.current = { line, column: 0 }
    cursorSlideRef.current = next
    activeSlideRef.current = next
    setActiveSlide(next)
    rememberCursor(current.path, line, 0, next)
    if (!fromPreviewScroll) scrollToSlide(next, true)
    setSelectionRequest({
      id: ++selectionSeqRef.current,
      path: current.path,
      line,
      column: 0,
      start,
      end: start,
      focus,
      scroll: true,
    })
    if (focus && mode === 'preview') {
      setMode('split')
      storeRef.current.mode = 'split'
      schedulePersist()
    }
  }, [mode, rememberCursor, schedulePersist, scrollToSlide])

  moveEditorToSlideRef.current = moveEditorToSlide

  const summarizeOpenDeckRef = useRef(null)

  function restoreRecoveredDraft() {
    const draft = recoveredDraft
    const current = deckRef.current
    if (!draft || !current || draft.path !== current.path) return
    applyDeck({ ...current, content: draft.content, revision: draft.revision || current.revision })
    setRecoveredDraft(null)
    setSaveState({ status: 'idle' })
    const line = Math.min(lastCursorRef.current.line, Math.max(0, splitLines(draft.content).length - 1))
    const start = offsetForLineColumn(draft.content, line, 0)
    const slide = slideIndexForLine(slideRanges(draft.content), line)
    cursorSlideRef.current = slide
    activeSlideRef.current = slide
    setActiveSlide(slide)
    if (mode === 'preview') {
      setMode('split')
      storeRef.current.mode = 'split'
      schedulePersist()
    }
    setSelectionRequest({
      id: ++selectionSeqRef.current,
      path: current.path,
      line,
      column: 0,
      start,
      end: start,
      focus: true,
      scroll: true,
    })
  }

  function copyDeckText(text) {
    window.clearTimeout(copyTimerRef.current)
    const fallbackCopy = () => {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.left = '-9999px'
      document.body.appendChild(area)
      area.select()
      let copied = false
      try { copied = typeof document.execCommand === 'function' && document.execCommand('copy') } catch { copied = false }
      area.remove()
      return copied
    }
    const showResult = (ok) => {
      setCopiedEdits(ok ? 'copied' : 'failed')
      copyTimerRef.current = window.setTimeout(() => setCopiedEdits(''), 2200)
    }
    try {
      const write = navigator.clipboard?.writeText(text)
      if (!write) {
        showResult(fallbackCopy())
        return
      }
      void write.then(
        () => showResult(true),
        () => showResult(fallbackCopy()),
      )
    } catch {
      showResult(fallbackCopy())
    }
  }

  const openLibrary = useCallback(() => {
    setLibraryQuery('')
    setOpenError(null)
    setExplorerOpen(false)
    setLibraryOpen(true)
    if (!decksLoaded && !decksLoading) void loadDeckList()
  }, [decksLoaded, decksLoading, loadDeckList])

  openLibraryRef.current = openLibrary

  const refreshExplorerSoon = useCallback(() => {
    window.clearTimeout(explorerRefreshTimer.current)
    explorerRefreshTimer.current = window.setTimeout(() => {
      void Promise.all([loadDeckList(), loadProjectFiles()])
    }, 500)
  }, [loadDeckList, loadProjectFiles])
  const refreshExplorerRef = useRef(refreshExplorerSoon)
  refreshExplorerRef.current = refreshExplorerSoon

  const summarizeOpenDeck = useCallback(() => {
    const current = deckRef.current
    if (!current) return
    const draft = readDrafts()[current.path]
    const conflictState = conflictRef.current
    const stored = storeRef.current.decks[current.path] ?? {}
    const trayEntry = storeRef.current.openDecksState?.[current.path] ?? {}
    const saveStatus = conflictState
      ? 'conflict'
      : current.content !== current.savedContent
        ? 'unsaved'
        : stored.conflict
          ? 'conflict'
          : 'saved'
    const savedDeck = storeRef.current.decks[current.path] ?? {}
    const currentState = storeRef.current.openDecksState?.[current.path] ?? {}
    const nextSlideCount = slideRanges(current.content).length
    const changedSinceLastTraySave = current.savedContent !== current.content &&
      JSON.stringify(currentState.fingerprint ?? []) !== JSON.stringify(slideFingerprints(current.savedContent))
    storeRef.current.openDecksState = {
      ...(storeRef.current.openDecksState ?? {}),
      [current.path]: {
        ...currentState,
        path: current.path,
        name: current.name,
        relativePath: current.relativePath,
        workspaceTitle: current.workspaceTitle,
        line: lastCursorRef.current.line,
        slide: activeSlideRef.current,
        fingerprint: slideFingerprints(current.content),
        slideCount: nextSlideCount,
        changedSlide: changedSinceLastTraySave
          ? firstChangedSlide(currentState.fingerprint, slideFingerprints(current.savedContent))
          : currentState.changedSlide,
        conflict: saveStatus === 'conflict' || Boolean(trayEntry.conflict && current.content === current.savedContent && !conflictState),
        draft: Boolean(conflictState || trayEntry.draft || (draft && draft.content !== current.savedContent && draft.content !== current.content)),
        unsaved: current.content !== current.savedContent,
        updatedAt: Date.now(),
      },
    }
    persistStore()
    setTrayStateTick((tick) => tick + 1)
  }, [persistStore])
  summarizeOpenDeckRef.current = summarizeOpenDeck

  const leaveDeckForTray = useCallback(() => {
    const current = deckRef.current
    if (!current) return
    summarizeOpenDeck()
    const state = storeRef.current.openDecksState?.[current.path]
    if (state) {
      storeRef.current.openDecksState[current.path] = {
        ...state,
        draft: current.content !== current.savedContent || Boolean(conflictRef.current),
        unsaved: current.content !== current.savedContent,
      }
      persistStore()
    }
    if (!conflictRef.current && current.content !== current.savedContent) {
      stashDraft(current.path, current.content, current.revision)
    }
  }, [summarizeOpenDeck])

  const selectTrayDeck = useCallback(async (path) => {
    if (!path || path === deckRef.current?.path) return
    leaveDeckForTray()
    await openDeckRef.current?.(path)
  }, [leaveDeckForTray])

  const closeTrayDeck = useCallback((path) => {
    const current = deckRef.current
    if (current?.path === path) {
      if (current.content !== current.savedContent) stashDraft(path, current.content, current.revision)
      applyDeck(null)
      conflictRef.current = null
      setConflict(null)
    setRenderedHtml(null)
    setPendingHtml(null)
    resetIncrementalRenderState()
    setRecoveredDraft(null)
      iframeReadyRef.current = false
      frameSyncedRef.current = false
      openSeqRef.current += 1
      setLoadingDeck(false)
      storeRef.current.lastDeckPath = null
      persistStore()
    }
    removeOpenDeck(path)
    if (storeRef.current.openDecksState) {
      delete storeRef.current.openDecksState[path]
      persistStore()
    }
    refreshRecentSummariesSoon()
  }, [applyDeck, persistStore, refreshRecentSummariesSoon, removeOpenDeck])

  function closeLibrary() {
    setLibraryOpen(false)
    setOpenError(null)
    window.setTimeout(() => deckButtonRef.current?.focus(), 0)
  }

  function handleEditorChange(event) {
    const current = deckRef.current
    if (!current) return
    const value = event.target.value
      applyDeck({ ...current, content: value })
      stashDraft(current.path, value, current.revision)
    if (saveState.status !== 'idle') setSaveState({ status: 'idle' })
    updateCursorFromEditor(value, event.target.selectionStart)
    summarizeOpenDeck()
  }

  function handleEditorSelect() {
    const element = textareaRef.current
    const current = deckRef.current
    if (!element || !current) return
    if (eventPaintFrame.current === null) eventPaintFrame.current = window.requestAnimationFrame(() => {
      eventPaintFrame.current = null
      // Read the live deck/selection when the frame runs: a delayed frame
      // must not scroll the preview back to an older snapshot after newer
      // typing, a slide click or another deck switch.
      const liveDeck = deckRef.current
      const liveEditor = textareaRef.current
      if (!liveDeck || !liveEditor || document.activeElement !== liveEditor) return
      updateCursorFromEditor(liveDeck.content, liveEditor.selectionStart)
    })
  }

  function handleEditorKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      event.stopPropagation()
      const element = event.currentTarget
      const current = deckRef.current
      if (!current) return
      const history = current.history ?? []
      if (history.length === 0) return
      const before = history[history.length - 1]
      const after = {
        value: element.value,
        start: element.selectionStart,
        end: element.selectionEnd,
      }
      const restore = event.shiftKey ? before : before.undo
      const nextHistory = event.shiftKey ? [...history, { ...before, undo: after }] : history.slice(0, -1)
      applyDeck({ ...current, content: restore.value, history: nextHistory })
      stashDraft(current.path, restore.value, current.revision)
      setSaveState({ status: 'idle' })
      updateCursorFromEditor(restore.value, restore.start)
      const cursor = lineColumnAtOffset(restore.value, restore.start)
      setSelectionRequest({
        id: ++selectionSeqRef.current,
        path: current.path,
        line: cursor.line,
        column: cursor.column,
        start: restore.start,
        end: restore.end,
        focus: true,
        scroll: true,
      })
      return
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault()
      event.stopPropagation()
      void saveNowRef.current?.()
      return
    }
    if (event.key === 'Escape') {
      // An explicit way out for keyboard users. Tab is captured for
      // indentation, so Escape must release focus to the rest of the panel.
      event.currentTarget.blur()
      return
    }
    if (event.key !== 'Tab') return
    if (conflictRef.current || recoveredDraft) return
    const current = deckRef.current
    if (!current) return
    event.preventDefault()
    const element = event.currentTarget
    const value = element.value
    const start = element.selectionStart
    const end = element.selectionEnd

    const edit = indentEdit(value, start, end, event.shiftKey)
    if (!edit.changed) return
    const { value: next, start: nextStart, end: nextEnd } = edit

    applyDeck({ ...current, content: next, history: undefined })
    stashDraft(current.path, next, current.revision)
    setSaveState({ status: 'idle' })
    updateCursorFromEditor(next, nextStart)
    const nextCursor = lineColumnAtOffset(next, nextStart)
    setSelectionRequest({
      id: ++selectionSeqRef.current,
      path: current.path,
      line: nextCursor.line,
      column: nextCursor.column,
      start: nextStart,
      end: nextEnd,
      focus: true,
      scroll: false,
    })
  }

  function handleEditorScroll(event) {
    const element = event.currentTarget
    if (gutterRef.current) gutterRef.current.scrollTop = element.scrollTop
    if (highlightRef.current) {
      highlightRef.current.scrollTop = element.scrollTop
      // The textarea is transparent and the coloured <pre> sits underneath it.
      // Keep both layers on the same character when a long line is scrolled.
      highlightRef.current.scrollLeft = element.scrollLeft
    }
  }

  async function openDeckTerminal() {
    const current = deckRef.current
    if (!current || terminalOpeningRef.current) return
    terminalOpeningRef.current = true
    setTerminalOpening(true)
    setTerminalError('')
    try {
      await apiRequest('/terminal', { method: 'POST', body: { path: current.path } })
    } catch (error) {
      setTerminalError(describeError(t, error))
    } finally {
      terminalOpeningRef.current = false
      setTerminalOpening(false)
    }
  }

  async function exportDeck(format = 'html') {
    const current = deckRef.current
    if (!current || exportInFlightRef.current) return
    const selectedFormat = ['html', 'pptx', 'pdf'].includes(format) ? format : 'html'
    exportInFlightRef.current = true
    setExportState({ status: 'working', format: selectedFormat, message: '', detail: '', result: null })
    try {
      const payload = await apiRequest('/export', {
        method: 'POST',
        body: { path: current.path, format: selectedFormat, content: current.content },
      })
      setExportState({ status: 'success', format: selectedFormat, message: '', detail: '', result: payload.export })
    } catch (error) {
      const message = error?.code === 'network_error' ? t('errNetwork') : (error?.message || describeError(t, error))
      const detail = typeof error?.payload?.detail === 'string' ? error.payload.detail : ''
      setExportState({ status: 'error', format: selectedFormat, message, detail, result: null })
    } finally {
      exportInFlightRef.current = false
    }
  }

  function openNewDeckDialog() {
    if (!projectFiles.workspace?.id || !chatBridge?.sessions) return
    setLibraryOpen(false)
    setLibraryQuery('')
    setExplorerOpen(false)
    setOpenError(null)
    setNewDeckCreated(null)
    setNewDeckWorksheet(null)
    newDeckBaselineRef.current = new Set(decks.map((item) => item.path))
    newDeckBaselinePdfRef.current = new Set(projectFiles.entries.filter(isWorksheetPdfEntry).map((entry) => entry.path))
    newDeckAutoOpenedRef.current = ''
    newDeckAgent.reset()
    setNewDeckOpen(true)
  }

  function closeNewDeckDialog() {
    setNewDeckOpen(false)
    setNewDeckCreated(null)
    setNewDeckWorksheet(null)
    newDeckAgent.reset()
    window.setTimeout(() => newDeckButtonRef.current?.focus(), 0)
  }

  function openGithubDialog() {
    setLibraryOpen(false)
    setLibraryQuery('')
    setExplorerOpen(false)
    setOpenError(null)
    setGithubOpen(true)
  }

  function closeGithubDialog() {
    setGithubOpen(false)
    window.setTimeout(() => githubButtonRef.current?.focus(), 0)
  }

  async function openCreatedNewDeck(createdOverride = null) {
    const created = createdOverride ?? newDeckCreated
    if (!created) return
    if (newDeckAgent.sessionId) chats.adoptSession(created.path, newDeckAgent.sessionId, created, newDeckAgent.preset)
    await openDeckRef.current?.(created.path)
    if (deckRef.current?.path !== created.path) return
    setNewDeckOpen(false)
    setNewDeckCreated(null)
    setNewDeckWorksheet(null)
    newDeckAgent.reset()
    setMode('split')
    storeRef.current.mode = 'split'
    schedulePersist()
    await Promise.all([loadDeckList(), loadProjectFiles()])
  }
  openCreatedNewDeckRef.current = openCreatedNewDeck

  useLayoutEffect(() => {
    const element = textareaRef.current
    if (!element || !highlightRef.current) return
    highlightRef.current.scrollTop = element.scrollTop
    highlightRef.current.scrollLeft = element.scrollLeft
  }, [deck?.content, mode, codeTheme])

  const selectDeck = useCallback(async (path) => {
    if (!path) return
    const current = deckRef.current
    if (current && current.path === path) {
      setLibraryOpen(false)
      setExplorerOpen(false)
      return
    }
    if (current) {
      if (conflictRef.current) {
        setOpenError(t('conflictBeforeSwitch'))
        return
      }
      if (current.content !== current.savedContent) {
        // Flush a pending debounce before leaving the deck. If the write is
        // refused (for example, the file changed on disk), stay on the deck.
        const saved = await saveNowRef.current?.()
        const latest = deckRef.current
        if (!saved || !latest || conflictRef.current || latest.content !== latest.savedContent) {
          setOpenError(t('saveBeforeSwitchFailed'))
          return
        }
      }
    }
    await openDeckRef.current?.(path)
  }, [t])

  const slideFacts = useMemo(() => {
    return deck ? { ranges: slideRanges(deck.content) } : { ranges: [] }
  }, [deck?.content])

  const lineCount = useMemo(() => {
    if (!deck) return 0
    return splitLines(deck.content).length
  }, [deck?.content])

  const slideCount = slideFacts.ranges.length
  const currentSlide = Math.max(0, Math.min(activeSlide, Math.max(0, slideCount - 1)))
  const activeRange = slideCount > 0 ? slideFacts.ranges[currentSlide] : null
  const dirty = deck !== null && deck.content !== deck.savedContent

  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      setHomeLoading(true)
      const storedHomeId = readHomeId()
      try {
        if (storedHomeId) {
          try {
            // Re-bind this browser's remembered folder after a Host restart.
            // The Host itself always starts blank and never guesses a home.
            const selected = await apiRequest('/home', { method: 'POST', body: { workspaceId: storedHomeId } })
            if (cancelled) return
            setHome(selected.home)
            setHomeWorkspaces(Array.isArray(selected.workspaces) ? selected.workspaces : [])
            setHomeError('')
            setHomeLoading(false)
            await beginHomeSession()
            return
          } catch (error) {
            if (cancelled) return
            if (error?.status !== 404) throw error
            writeHomeId(null)
          }
        }
        const info = await apiRequest('/home')
        if (cancelled) return
        // No chosen home: show the blank chooser and remove any deck-specific
        // local state an older project-scoped build may have left behind.
        writeStore(emptyStore())
        writeDrafts({})
        storeRef.current = emptyStore()
        openDecksRef.current = []
        setSelectedTabs([])
        setRecentSummaries([])
        setHome(null)
        setHomeWorkspaces(Array.isArray(info.workspaces) ? info.workspaces : [])
        setHomeError(storedHomeId ? t('homePreviousMissing') : '')
        setHomeLoading(false)
        setInitializing(false)
      } catch (error) {
        if (cancelled) return
        setHomeError(t('homeLoadFailed', { message: error?.message || describeError(t, error) }))
        setHomeLoading(false)
        setInitializing(false)
      }
    }
    void boot()
    return () => { cancelled = true }
  }, [beginHomeSession, t])

  useEffect(() => {
    if (!libraryOpen && !newDeckOpen && !githubOpen && !homeChooserOpen) return undefined
    const header = headerRef.current
    const background = contentRef.current
    const tray = rootRef.current?.querySelector('.mp-deck-tray')
    header?.setAttribute('inert', '')
    background?.setAttribute('inert', '')
    tray?.setAttribute('inert', '')
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        // The shipped composer owns Escape (menus, Esc-Esc cancellation). The
        // agent-only view closes with its explicit Back button instead.
        if (homeChooserOpen) {
          event.stopPropagation()
          if (choosingHomeId === null) setHomeChooserOpen(false)
        } else if (libraryOpen) {
          event.stopPropagation()
          closeLibrary()
        } else if (githubOpen) {
          event.stopPropagation()
          closeGithubDialog()
        }
        return
      }
      if (event.key !== 'Tab') return
      const overlay = homeChooserOpen ? rootRef.current?.querySelector('.mp-home-card') : libraryOpen ? overlayRef.current : newDeckOpen ? newDeckOverlayRef.current : githubOverlayRef.current
      if (!overlay) return
      const focusable = Array.from(overlay.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0)
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey) {
        if (active === first || !overlay.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !overlay.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      header?.removeAttribute('inert')
      background?.removeAttribute('inert')
      tray?.removeAttribute('inert')
    }
  }, [libraryOpen, newDeckOpen, githubOpen, homeChooserOpen, choosingHomeId])

  useEffect(() => {
    if (!explorerOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setExplorerOpen(false)
      window.setTimeout(() => filesButtonRef.current?.focus(), 0)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [explorerOpen])

  useEffect(() => {
    return () => {
      window.clearTimeout(persistTimerRef.current)
      window.clearTimeout(noticeTimerRef.current)
      window.clearTimeout(copyTimerRef.current)
      window.clearTimeout(trayRefreshTimer.current)
      window.clearTimeout(summaryTimerRef.current)
      window.clearTimeout(explorerRefreshTimer.current)
      persistStore()
      // Leaving the panel (switching to another DSH panel or unmounting the
      // plugin) does not cancel a pending autosave.
      const latest = deckRef.current
      if (latest && latest.content !== latest.savedContent) {
        // Keep a synchronous local draft before the component goes away. If
        // the leave-time request fails, the next open can offer this back.
        stashDraft(latest.path, latest.content, latest.revision)
        if (!conflictRef.current) void saveNowRef.current?.()
      }
    }
  }, [persistStore])

  useEffect(() => {
    if (!dirty) return undefined
    const onBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const onPageHide = () => {
      const current = deckRef.current
      if (!current || conflictRef.current || current.content === current.savedContent) return
      if (typeof navigator.sendBeacon !== 'function') return
      const body = JSON.stringify({
        path: current.path,
        content: current.content,
        expectedRevision: current.revision,
      })
      navigator.sendBeacon(`${API_BASE}/save`, new Blob([body], { type: 'application/json' }))
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') void saveNowRef.current?.()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('pagehide', onPageHide)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [dirty])

  useEffect(() => {
    if (!deck || deck.content === deck.savedContent || conflict) return undefined
    const timer = window.setTimeout(() => { void saveNowRef.current?.() }, SAVE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [deck?.content, deck?.savedContent, deck?.path, conflict])

  useEffect(() => {
    if (!deck) return
    if (activeSlideRef.current >= slideFacts.ranges.length) {
      const next = Math.max(0, slideFacts.ranges.length - 1)
      activeSlideRef.current = next
      setActiveSlide(next)
    }
  }, [deck?.content, slideFacts.ranges.length])

  function cancelPatchWait() {
    if (patchTimerRef.current) window.clearTimeout(patchTimerRef.current)
    patchTimerRef.current = 0
    patchInFlightRef.current = null
  }

  function triggerFullRender() {
    pendingPatchRef.current = null
    forceFullRenderRef.current = true
    setRenderNonce((nonce) => nonce + 1)
  }

  function resetIncrementalRenderState() {
    cancelPatchWait()
    pendingPatchRef.current = null
    appliedRenderIdRef.current = ''
    forceFullRenderRef.current = false
  }

  function dispatchIncrementalPatch(result) {
    if (!result || result.incremental !== true) return
    if (patchInFlightRef.current) {
      // Coalesce edits while a patch is awaiting its acknowledgement. The
      // newest result is dispatched only after the previous one lands.
      pendingPatchRef.current = result
      return
    }
    if (result.baseRenderId !== appliedRenderIdRef.current) {
      pendingPatchRef.current = result
      if (!pendingHtmlRef.current) triggerFullRender()
      return
    }
    const hasChanges = Array.isArray(result.changedSlides) && result.changedSlides.length > 0
    const hasCssChange = result.cssChanged === true && typeof result.css === 'string'
    if (!hasChanges && !hasCssChange) {
      appliedRenderIdRef.current = result.renderId
      setRenderError(null)
      setRendering(false)
      return
    }
    const frame = iframeRef.current
    if (!frame?.contentWindow || !frameSyncedRef.current) {
      pendingPatchRef.current = result
      if (!pendingHtmlRef.current) triggerFullRender()
      return
    }
    const patchId = ++patchSeqRef.current
    cancelPatchWait()
    patchInFlightRef.current = { patchId, result }
    frame.contentWindow.postMessage({
      source: 'dsh-marp-live-preview',
      type: 'patch',
      patchId,
      patch: {
        changedSlides: Array.isArray(result.changedSlides) ? result.changedSlides : [],
        ...(hasCssChange ? { css: result.css } : {}),
      },
    }, '*')
    // A live frame normally acknowledges in the next message turn. If it is
    // torn down or rejects the patch, recover with a complete staged iframe
    // rather than leaving a half-applied preview.
    patchTimerRef.current = window.setTimeout(() => {
      if (patchInFlightRef.current?.patchId === patchId) {
        cancelPatchWait()
        triggerFullRender()
      }
    }, 5000)
  }

  function finishIncrementalPatch(patchId, ok) {
    const inFlight = patchInFlightRef.current
    if (!inFlight || inFlight.patchId !== patchId) return
    cancelPatchWait()
    if (!ok || renderedHtmlRef.current === null) {
      triggerFullRender()
      return
    }
    appliedRenderIdRef.current = inFlight.result.renderId
    setRenderError(null)
    const queued = pendingPatchRef.current
    pendingPatchRef.current = null
    if (queued) dispatchIncrementalPatch(queued)
    else setRendering(false)
  }

  useEffect(() => {
    if (!deck) return undefined
    if (renderedDeckPathRef.current !== deck.path || renderedHtmlRef.current === null) {
      renderedDeckPathRef.current = deck.path
      resetIncrementalRenderState()
    }
    const seq = ++renderSeqRef.current
    setRendering(true)
    // Keep the last verified document on screen through debounce/raster work.
    // `srcDoc` swaps only after the complete new document has compiled, and an
    // in-flight render must never blank or replace its predecessor.
    const timer = window.setTimeout(async () => {
      try {
        const useFull = forceFullRenderRef.current || !appliedRenderIdRef.current
        const baseRenderId = appliedRenderIdRef.current
        forceFullRenderRef.current = false
        const result = await apiRequest('/render', {
          method: 'POST',
          body: { path: deck.path, content: deck.content, ...(useFull ? {} : { baseRenderId }) },
        })
        if (seq !== renderSeqRef.current) return
        if (result.incremental === true) {
          setRenderError(null)
          if (pendingHtmlRef.current) {
            // A newer incremental result supersedes an older staged full
            // document: never let that stale iframe commit over this patch.
            pendingHtmlRef.current = null
            setPendingHtml(null)
          }
          dispatchIncrementalPatch(result)
          return
        }
        // Stage the new document off-screen and swap only after its iframe
        // has loaded. The current slide stays visible until then; never clear
        // the stage while a newer render is pending.
        if (renderedHtmlRef.current?.html === result.html) {
          appliedRenderIdRef.current = result.renderId || appliedRenderIdRef.current
          pendingPatchRef.current = null
          setPendingHtml(null)
          setRenderError(null)
          setRendering(false)
          return
        }
        if (pendingHtmlRef.current?.html === result.html) return
        pendingPatchRef.current = null
        previewSeqRef.current += 1
        setPendingHtml({ html: result.html, id: previewSeqRef.current, revision: deck.revision, renderId: result.renderId || '' })
        setRenderError(null)
      } catch (error) {
        if (seq !== renderSeqRef.current) return
        setRenderError(describeError(t, error))
        setRendering(false)
      }
    }, 240)
    return () => window.clearTimeout(timer)
  }, [deck?.path, deck?.content, renderNonce, t])

  useEffect(() => {
    const onMessage = (event) => {
      const frame = iframeRef.current
      const pendingFrame = pendingFrameRef.current
      const fromPending = Boolean(pendingFrame && event.source === pendingFrame.contentWindow)
      if ((!frame || event.source !== frame.contentWindow) && !fromPending) return
      const data = event.data
      if (!data || data.source !== 'dsh-marp-live-preview-frame') return
      if (fromPending) {
        // The staged frame has painted its requested slide while still hidden.
        // Only now is it safe to reuse that loaded document as the visible
        // frame, so the swap cannot expose an unstyled or empty stage.
        if (data.type === 'active-confirmed') commitPendingPreview(pendingHtmlRef.current?.id)
        return
      }
      if (!frame) return
      if (data.type === 'needs-sync') {
        iframeReadyRef.current = true
        frameSyncedRef.current = true
        sendFrameTheme()
        scrollToSlide(activeSlideRef.current, false)
      } else if (data.type === 'active-confirmed') {
        if (!frameSyncedRef.current) return
        const next = Number(data.index)
        if (Number.isInteger(next) && next !== activeSlideRef.current) {
          activeSlideRef.current = next
          cursorSlideRef.current = next
          setActiveSlide(next)
        }
      } else if (data.type === 'visible') {
        if (!frameSyncedRef.current) return
        const next = Number(data.index)
        if (Number.isInteger(next) && next !== activeSlideRef.current) {
          activeSlideRef.current = next
          cursorSlideRef.current = next
          setActiveSlide(next)
        }
      } else if (data.type === 'patched') {
        finishIncrementalPatch(data.patchId, data.ok === true)
      } else if (data.type === 'edit') {
        moveEditorToSlideRef.current?.(Number(data.index))
      } else if (data.type === 'navigate') {
        // A trackpad/wheel scroll has already centred this slide in the frame.
        // Move the code to the same slide without grabbing focus or bouncing
        // another scroll command back to the already-settled preview.
        moveEditorToSlideRef.current?.(Number(data.index), { focus: false, fromPreviewScroll: true })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [scrollToSlide, sendFrameTheme])

  useEffect(() => {
    const path = deck?.path
    if (!path) return undefined
    let cancelled = false
    let checking = false
    let pendingCheck = false
    let stream = null
    let retryTimer = 0
    let retryAttempt = 0

    const copyToOpened = (source) => ({
      path: source.path,
      workspaceId: source.workspaceId,
      workspaceTitle: source.workspaceTitle,
      relativePath: source.relativePath,
      name: source.name,
      baseHref: source.baseHref,
      content: source.content,
      eol: source.eol,
      revision: source.revision,
      mtimeMs: source.mtimeMs,
      slideCount: source.slideCount,
    })

    const synchronize = async () => {
      if (cancelled) return
      if (checking) {
        pendingCheck = true
        return
      }
      checking = true
      try {
        while (!cancelled) {
          const opened = deckRef.current
          if (!opened || opened.path !== path) return
          if (saveInFlightRef.current) return
          const fresh = await apiRequest(`/deck?path=${encodeURIComponent(path)}`)
          if (cancelled) return
          const latest = deckRef.current
          if (!latest || latest.path !== path) return
          if (fresh.deck.revision === latest.revision) {
            if (conflictRef.current) {
              if (latest.content !== latest.savedContent) removeDraft(latest.path)
              clearConflict()
              setConfirmReload(false)
              setSaveState({ status: 'idle' })
            }
            return
          }
          if (latest.content !== latest.savedContent) {
            changeConflict({
              message: t('changedOnDiskBody'),
              revision: fresh.deck.revision,
              mtimeMs: fresh.deck.mtimeMs,
            })
            return
          }
          const next = copyToOpened(fresh.deck)
          adoptDeckRef.current?.(next, { focus: false })
          clearConflict()
          setSaveState({ status: 'idle' })
          setRenderError(null)
          setExternalNotice(true)
          refreshExplorerRef.current?.()
          window.clearTimeout(noticeTimerRef.current)
          noticeTimerRef.current = window.setTimeout(() => setExternalNotice(false), 3500)
          setRenderNonce((nonce) => nonce + 1)
          // If a second write arrived during the read, keep draining. The next
          // revision is compared to the snapshot just adopted, not stale state.
          const after = deckRef.current
          if (!after || after.path !== path || after.revision !== next.revision) return
        }
      } catch {
        // Watcher coalescing: a disconnected stream retries through EventSource.
        // A transient failed read is retried by the convergence poll without
        // touching local editor text.
        if (!cancelled) {
          window.clearTimeout(retryTimer)
          retryTimer = window.setTimeout(() => { void synchronize() }, retryAttempt === 0 ? 1000 : Math.min(5000, 300 * (2 ** retryAttempt)))
        }
      } finally {
        checking = false
        if (pendingCheck && !cancelled) {
          pendingCheck = false
          void synchronize()
        }
      }
    }

    const connect = () => {
      if (cancelled) return
      try { stream?.close() } catch { /* already closed */ }
      stream = new EventSource(`${API_BASE}/watch?path=${encodeURIComponent(path)}`)
      stream.addEventListener('revision', () => {
        retryAttempt = 0
        void synchronize()
      })
      stream.addEventListener('failure', (event) => {
        if (cancelled) return
        try {
          const data = JSON.parse(event.data)
          if (data?.code === 'not_found') setOpenError(t('errNotFound'))
        } catch { /* keep the editor intact */ }
      })
      stream.onerror = () => {
        if (cancelled) return
        stream?.close()
        stream = null
        const delay = Math.min(5000, 300 * (2 ** retryAttempt))
        retryAttempt += 1
        retryTimer = window.setTimeout(connect, delay)
      }
    }

    connect()
    // The SSE event is the fast path. This low-cost convergence check covers a
    // blocked/buffered proxy and missed filesystem events; it does not rescan
    // the library or render a frame unless the revision really changed.
    const convergence = window.setInterval(() => { void synchronize() }, 5000)
    return () => {
      cancelled = true
      window.clearInterval(convergence)
      window.clearTimeout(retryTimer)
      try { stream?.close() } catch { /* already closed */ }
    }
  }, [deck?.path, adoptDeckRef, changeConflict, clearConflict, t])

  useEffect(() => {
    const body = document.body
    const html = document.documentElement
    const observer = new MutationObserver(() => sendFrameTheme())
    observer.observe(body, { attributes: true, attributeFilter: ['style', 'class', 'data-ds-dark-theme'] })
    observer.observe(html, { attributes: true, attributeFilter: ['style', 'class', 'data-ds-dark-theme'] })
    return () => observer.disconnect()
  }, [sendFrameTheme])

  useLayoutEffect(() => {
    if (!selectionRequest) return
    const element = textareaRef.current
    if (!element || !deck || deck.path !== selectionRequest.path) return
    if (selectionRequest.focus) element.focus({ preventScroll: true })
    element.setSelectionRange(selectionRequest.start, selectionRequest.end)
    if (selectionRequest.scroll) {
      // Slide navigation is an editing jump: pin the first line of the slide
      // to the top of the source viewport instead of centring it.
      // `selectionRequest.line` is the zero-based line index returned by
      // firstContentLineForSlide; multiplying by the line height puts that
      // line at the top of the textarea's content (below its top padding).
      const top = Math.max(0, selectionRequest.line * LINE_HEIGHT)
      element.scrollTop = top
      if (gutterRef.current) gutterRef.current.scrollTop = top
      if (highlightRef.current) {
        highlightRef.current.scrollTop = element.scrollTop
        highlightRef.current.scrollLeft = element.scrollLeft
      }
    }
    setSelectionRequest(null)
  }, [deck, mode, selectionRequest])

  function handleIframeLoad() {
    iframeReadyRef.current = true
    frameSyncedRef.current = true
    const frame = iframeRef.current
    if (!frame) return
    window.setTimeout(() => {
      if (iframeRef.current !== frame) return
      frame.contentWindow?.postMessage({
        source: 'dsh-marp-live-preview',
        type: 'scroll',
        index: activeSlideRef.current,
        smooth: false,
        }, '*')
      sendFrameTheme()
    }, 0)
  }

  function commitPendingPreview(id) {
    const pending = pendingHtmlRef.current
    if (!pending || pending.id !== id) return
    const queued = pendingPatchRef.current
    pendingPatchRef.current = null
    cancelPatchWait()
    appliedRenderIdRef.current = pending.renderId || ''
    // This iframe was rendered and loaded behind the current slide. Its
    // DOM node is reused as the visible frame by using the same React key,
    // so the swap does not reload or blank the preview.
    if (pendingFrameRef.current) iframeRef.current = pendingFrameRef.current
    setRenderedHtml(pending)
    setPendingHtml(null)
    setRendering(Boolean(queued && queued.renderId !== appliedRenderIdRef.current))
    iframeReadyRef.current = true
    frameSyncedRef.current = true
    if (queued) {
      if (queued.baseRenderId === appliedRenderIdRef.current) {
        dispatchIncrementalPatch(queued)
      } else if (queued.renderId !== appliedRenderIdRef.current) {
        // The queued patch was based on the older snapshot. Re-render from the
        // newly committed frame so no edit is dropped or applied twice.
        triggerFullRender()
      }
    }
  }

  function handlePendingPreviewLoad(id) {
    const pending = pendingHtmlRef.current
    const frame = pendingFrameRef.current
    if (!pending || pending.id !== id || !frame?.contentWindow) return
    // Prepare the staged document while it is still invisible: select the
    // requested slide and apply the preview theme. Wait for its
    // `active-confirmed` reply (handled above) before making it visible.
    frame.contentWindow.postMessage({
      source: 'dsh-marp-live-preview',
      type: 'scroll',
      index: activeSlideRef.current,
      smooth: false,
    }, '*')
    sendFrameTheme(frame)
    // A loaded frame should confirm immediately. Keep a quiet fallback so a
    // missed acknowledgement can never leave a user stuck on the old slide.
    window.setTimeout(() => {
      if (pendingHtmlRef.current?.id !== id) return
      const pendingFrame = pendingFrameRef.current
      if (pendingFrame?.contentDocument?.querySelector('.marp-slide-shell.is-active')) commitPendingPreview(id)
    }, 320)
  }

  useLayoutEffect(() => {
    if (!renderedHtml) return undefined
    const frame = iframeRef.current
    if (!frame) return undefined
    iframeReadyRef.current = true
    frameSyncedRef.current = true
    const timer = window.setTimeout(() => {
      if (iframeRef.current !== frame) return
      scrollToSlide(activeSlideRef.current, false)
      sendFrameTheme()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [renderedHtml, scrollToSlide, sendFrameTheme])

  const retryInitialLoad = () => {
    const path = lastAttemptedPathRef.current
    if (path) void openDeckRef.current?.(path, { initial: true })
    else {
      setLoadError(null)
      void loadDeckList()
    }
  }

  const chooseAnotherDeck = () => {
    setLoadError(null)
    void loadDeckList()
  }

  let saveKind = 'saved'
  let saveLabel = t('saved')
  if (conflict) {
    saveKind = 'error'
    saveLabel = t('changedOnDiskTitle')
  } else if (dirty) {
    if (saveState.status === 'saving') {
      saveKind = 'saving'
      saveLabel = t('saving')
    } else if (saveState.status === 'error') {
      saveKind = 'error'
      saveLabel = t('saveFailed')
    } else {
      saveKind = 'dirty'
      saveLabel = t('unsaved')
    }
  }

  const recent = Array.isArray(storeRef.current.recent) ? storeRef.current.recent : []
  const emptyHome = decksLoaded && !decksError && decks.length === 0

  const chatSetupBar = deck ? (
    <ChatSetupBar
      t={t}
      guidanceState={guidanceState}
      activePreset={chats.active?.preset ?? null}
      staleGuidance={staleGuidance}
      onFreshChat={() => {
        const workspaceId = deck?.workspaceId ?? projectFiles.workspace?.id
        if (workspaceId) forgetWorkspaceGuidanceTemplate(workspaceId)
        if (deck.path) void chats.retry(deck.path)
      }}
      strictGuidance={strictGuidance}
      onStrictGuidanceChange={setStrictGuidance}
      deck={deck}
      canReference={chats.canReference}
      onReference={(text) => chats.addDeckReference(deck.path, text)}
      checksDeckPath={deck.path}
    />
  ) : null

  let content
  if (!home) {
    content = (
      <div className="mp-home-page" data-home-state="blank">
        <HomeChooser
          t={t}
          workspaces={homeWorkspaces}
          home={null}
          loading={homeLoading}
          error={homeError}
          choosingId={choosingHomeId}
          onChoose={(workspace) => { void chooseHomeFolder(workspace) }}
          onRefresh={() => { void refreshHomeWorkspaces() }}
          inline
        />
      </div>
    )
  } else if (initializing) {
    content = (
      <div className="mp-empty-state" role="status" aria-live="polite">
        <Spin large />
        <span>{t('loadingDeck')}</span>
      </div>
    )
  } else if (loadError) {
    content = (
      <div className="mp-empty-state" role="alert">
        <AlertIcon size={24} />
        <h2>{t('couldNotOpenDeck')}</h2>
        <p>{loadError}</p>
        <div className="mp-empty-actions">
          <button type="button" className="mp-primary-button" onClick={retryInitialLoad}>{t('retry')}</button>
          <button type="button" className="mp-quiet-button" onClick={chooseAnotherDeck}>{t('chooseAnotherDeck')}</button>
        </div>
      </div>
    )
  } else if (!deck) {
    content = (
      <div className="mp-empty">
        <div className="mp-empty-inner">
          <div className="mp-empty-hero">
            <div className="mp-empty-icon"><MarpGlyph size={26} /></div>
            <div>
              <h1 className="mp-empty-title">{t(emptyHome ? 'homeBlankTitle' : 'homeReadyTitle')}</h1>
              <p className="mp-empty-description">{t(emptyHome ? 'homeBlankDescription' : 'homeReadyDescription')}</p>
            </div>
          </div>
          <div className="mp-empty-home-actions">
            <div className="mp-empty-actions">
              <button type="button" className="mp-primary-button mp-example-button" onClick={() => { void addExampleDeck() }} disabled={exampleWorking}>
                {exampleWorking ? <Spin /> : <PlusIcon size={14} />}
                {t(exampleWorking ? 'exampleAdding' : 'exampleAdd')}
              </button>
              <button type="button" className="mp-quiet-button" onClick={() => { void loadDeckList() }} disabled={decksLoading}>
                {decksLoading ? <Spin /> : <RefreshIcon size={13} />} {t('refreshDecks')}
              </button>
            </div>
            <p className="mp-example-hint">{t('exampleAddHint')}</p>
            {exampleError && <div className="mp-home-error" role="alert"><AlertIcon size={15} /><span>{exampleError}</span></div>}
          </div>
          {!emptyHome && (
            <LibraryView
              t={t}
              title={t('otherDecks')}
              decks={decks}
              recent={recent}
              loading={decksLoading}
              loaded={decksLoaded}
              error={decksError}
              openError={openError}
              query={libraryQuery}
              onQueryChange={setLibraryQuery}
              onPick={selectDeck}
              onRetry={() => { void loadDeckList() }}
            />
          )}
        </div>
      </div>
    )
  } else {
    content = (
      <>
        {recoveredDraft && (
          <div className="mp-banner" role="alert">
            <div className="mp-banner-main">
              <AlertIcon size={15} className="mp-banner-icon" />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t('draftFoundTitle')}</span>
                <span className="mp-banner-hint">{t('draftFoundHint')}</span>
              </div>
            </div>
            <div className="mp-banner-actions">
              <button type="button" className="mp-quiet-button" onClick={() => copyDeckText(recoveredDraft.content)}>
                {copiedEdits === 'copied' ? t('copiedEdits') : copiedEdits === 'failed' ? t('copyFailed') : t('copyMyEdits')}
              </button>
              <button
                type="button"
                className="mp-quiet-button"
                onClick={() => {
                  removeDraft(recoveredDraft.path)
                  setRecoveredDraft(null)
                }}
              >
                {t('discardDraft')}
              </button>
              <button type="button" className="mp-primary-button" onClick={restoreRecoveredDraft}>
                {t('restoreDraft')}
              </button>
            </div>
          </div>
        )}
        {conflict && (
          <div className="mp-banner" role="alert">
            <div className="mp-banner-main">
              <AlertIcon size={15} className="mp-banner-icon" />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t('changedOnDiskTitle')}</span>
                <span className="mp-banner-hint">
                  {confirmReload ? t('confirmReload') : `${t('changedOnDiskBody')} ${t('reloadWarning')}`}
                </span>
                {reloadError && <span className="mp-banner-hint" role="alert">{reloadError}</span>}
              </div>
            </div>
            <div className="mp-banner-actions">
              {confirmReload ? (
                <>
                  <button type="button" className="mp-primary-button" onClick={() => { void reloadFromDisk() }} disabled={reloading}>
                    {reloading ? <Spin /> : null}
                    {t('discardAndReload')}
                  </button>
                  <button type="button" className="mp-quiet-button" onClick={() => setConfirmReload(false)} disabled={reloading}>
                    {t('cancel')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="mp-quiet-button"
                    onClick={() => copyDeckText(deck.content)}
                  >
                    {copiedEdits === 'copied' ? t('copiedEdits') : copiedEdits === 'failed' ? t('copyFailed') : t('copyMyEdits')}
                  </button>
                  <button type="button" className="mp-primary-button" onClick={() => setConfirmReload(true)}>
                    {t('reloadFromDisk')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {saveState.status === 'error' && !conflict && (
          <div className="mp-banner" role="alert">
            <div className="mp-banner-main">
              <AlertIcon size={15} className="mp-banner-icon" />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t('saveFailed')}</span>
                <span className="mp-banner-hint">{saveState.message} {t('saveErrorHint')}</span>
              </div>
            </div>
            <div className="mp-banner-actions">
              <button type="button" className="mp-primary-button" onClick={() => { void saveNowRef.current?.() }}>
                {t('retry')}
              </button>
            </div>
          </div>
        )}
        {terminalError && (
          <div className="mp-banner" role="alert">
            <div className="mp-banner-main">
              <AlertIcon size={15} className="mp-banner-icon" />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t('terminalFailed')}</span>
                <span className="mp-banner-hint">{terminalError}</span>
              </div>
            </div>
            <div className="mp-banner-actions">
              <button type="button" className="mp-quiet-button" onClick={() => setTerminalError('')}>{t('closeNotice')}</button>
            </div>
          </div>
        )}
        {exportState.status === 'working' && (
          <div className="mp-banner mp-banner-info" role="status" aria-live="polite">
            <div className="mp-banner-main">
              <Spin />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t(exportActivity(exportState.format).title)}</span>
                <span className="mp-banner-hint">{t(exportActivity(exportState.format).hint)}</span>
              </div>
            </div>
          </div>
        )}
        {exportState.status === 'success' && exportState.result && (
          <div className="mp-banner mp-banner-info" role="status" aria-live="polite">
            <div className="mp-banner-main">
              <CheckIcon size={15} className="mp-banner-icon" />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t('exportSuccessTitle', { fileName: exportState.result.fileName, format: exportFormatLabel(exportState.result.format) })}</span>
                <span className="mp-banner-hint" title={exportState.result.path}>
                  {t('exportSavedTo', { path: exportState.result.relativePath })}
                  {exportState.result.replaced ? ` ${t('exportReplaced')}` : ''} · {formatFileSize(exportState.result.bytes)}
                  {exportState.result.opened ? ` · ${t('exportOpenedIn', { application: exportState.result.application || exportFormatLabel(exportState.result.format) })}` : ''}
                  {exportState.result.openError ? ` · ${t('exportOpenFailed', { message: exportState.result.openError })}` : ''}
                </span>
              </div>
            </div>
            <div className="mp-banner-actions">
              <button type="button" className="mp-icon-button" onClick={() => setExportState({ status: 'idle', format: 'html', message: '', detail: '', result: null })} aria-label={t('closeNotice')} title={t('closeNotice')}>
                <CloseIcon size={13} />
              </button>
            </div>
          </div>
        )}
        {exportState.status === 'error' && (
          <div className="mp-banner mp-export-error" role="alert">
            <div className="mp-banner-main">
              <AlertIcon size={15} className="mp-banner-icon" />
              <div className="mp-banner-copy">
                <span className="mp-banner-title">{t('exportFailedTitle')}</span>
                <span className="mp-banner-hint">{exportState.message}</span>
                {exportState.detail && <span className="mp-banner-detail">{exportState.detail}</span>}
              </div>
            </div>
            <div className="mp-banner-actions">
              <button type="button" className="mp-primary-button" onClick={() => { void exportDeck(exportState.format) }}>{t('retry')}</button>
              <button type="button" className="mp-quiet-button" onClick={() => setExportState({ status: 'idle', format: 'html', message: '', detail: '', result: null })}>{t('closeNotice')}</button>
            </div>
          </div>
        )}
        {externalNotice && (
          <div className="mp-banner mp-banner-info" role="status" aria-live="polite">
            <div className="mp-banner-main">
              <CheckIcon size={15} className="mp-banner-icon" />
              <span className="mp-banner-title">{t('updatedFromDisk')}</span>
            </div>
            <div className="mp-banner-actions">
              <button type="button" className="mp-icon-button" onClick={() => setExternalNotice(false)} aria-label={t('closeNotice')} title={t('closeNotice')}>
                <CloseIcon size={13} />
              </button>
            </div>
          </div>
        )}
        <div className="mp-workspace" data-mode={mode} data-three-pane>
          {mode !== 'preview' && (
            <section className="mp-pane mp-editor-pane" aria-label={t('source')}>
              <div className="mp-pane-head">
                <div className="mp-pane-title">
                  <span className="mp-file-badge">MD</span>
                  <span>{t('source')}</span>
                </div>
                <span className="mp-pane-meta">{t('lines', { count: String(lineCount) })}</span>
              </div>
              <div className="mp-editor-wrap mp-code-theme" data-code-theme={codeTheme} data-highlight-ready="true">
                <div className="mp-gutter" ref={gutterRef} aria-hidden="true">
                  <GutterLines
                    lineCount={lineCount}
                    activeStart={activeRange?.start ?? -1}
                    activeEnd={activeRange?.end ?? -1}
                  />
                </div>
                <div className="mp-editor-stage">
                  <pre className="mp-editor-highlight" aria-hidden="true" ref={highlightRef} data-highlight-theme={codeTheme}>
                    <code><HighlightTokens source={deck.content} tokens={codeTokens} palette={codePalette} /></code>
                  </pre>
                <textarea
                  ref={textareaRef}
                  className="mp-editor"
                  value={deck.content}
                  onChange={handleEditorChange}
                  onSelect={handleEditorSelect}
                  onScroll={handleEditorScroll}
                  onKeyDown={handleEditorKeyDown}
                  readOnly={conflict !== null || recoveredDraft !== null}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  wrap="off"
                  aria-label={t('editorLabel')}
                  aria-readonly={conflict !== null || recoveredDraft !== null || undefined}
                />
                </div>
              </div>
            </section>
          )}
          {mode !== 'source' && (
            <section className="mp-pane mp-preview-pane" aria-label={t('preview')}>
              <div className="mp-pane-head mp-preview-toolbar">
                <div className="mp-pane-title">
                  <span className="mp-file-badge">MARP</span>
                  <span>{t('preview')}</span>
                </div>
                <div className="mp-preview-controls">
                  <button
                    type="button"
                    className="mp-icon-button"
                    onClick={() => goToSlide(currentSlide - 1)}
                    disabled={currentSlide <= 0 || slideCount === 0}
                    aria-label={t('previousSlide')}
                    title={t('previousSlide')}
                  >
                    <ChevronLeftIcon />
                  </button>
                  <SlideNumberInput
                    current={currentSlide}
                    total={slideCount}
                    onJump={goToSlide}
                    prefix={t('slideJumpPrefix')}
                    ariaLabel={t('slideJumpLabel')}
                    title={t('slideJumpHint', { total: String(slideCount) })}
                  />
                  <button
                    type="button"
                    className="mp-icon-button"
                    onClick={() => goToSlide(currentSlide + 1)}
                    disabled={currentSlide >= slideCount - 1 || slideCount === 0}
                    aria-label={t('nextSlide')}
                    title={t('nextSlide')}
                  >
                    <ChevronRightIcon />
                  </button>
                  <button
                    type="button"
                    className="mp-tool-button"
                    aria-pressed={linkedScroll}
                    onClick={() => setLinkedScroll((value) => !value)}
                    title="Keep the source cursor, active slide and preview scroll aligned"
                  >
                    <FollowIcon />
                    <span>Linked scroll</span>
                  </button>
                  <button
                    type="button"
                    className="mp-tool-button"
                    onClick={() => moveEditorToSlide(currentSlide)}
                    title={t('editSlideTooltip')}
                    disabled={slideCount === 0}
                  >
                    <EditIcon />
                    <span>{t('editSlide')}</span>
                  </button>
                </div>
              </div>
              <div className="mp-preview-stage">
                {renderError && renderedHtml !== null && (
                  <div className="mp-preview-error" role="alert">
                    <AlertIcon size={15} className="mp-preview-error-icon" />
                    <div className="mp-preview-error-copy">
                      <span className="mp-preview-error-title">{t('previewFailed')}</span>
                      <span className="mp-preview-error-text">{renderError}</span>
                      <span className="mp-preview-error-hint">{t('renderErrorHint')}</span>
                    </div>
                  </div>
                )}
                {renderedHtml === null && renderError === null && (
                  <div className="mp-preview-state" role="status" aria-live="polite">
                    <Spin large />
                    <span>{t('renderingSlides')}</span>
                  </div>
                )}
                {renderedHtml === null && renderError !== null && (
                  <div className="mp-preview-state" role="alert">
                    <AlertIcon size={24} />
                    <strong>{t('previewFailed')}</strong>
                    <p>{renderError}</p>
                    <p>{t('renderErrorInitial')}</p>
                  </div>
                )}
                {(renderedHtml !== null || pendingHtml !== null) && (
                  <div className="mp-preview-frames">
                    {renderedHtml !== null && (
                      <iframe
                        key={renderedHtml.id}
                        ref={iframeRef}
                        className="mp-iframe"
                        title={t('previewLabel')}
                        sandbox="allow-scripts allow-same-origin"
                        srcDoc={renderedHtml.html}
                        onLoad={handleIframeLoad}
                      />
                    )}
                    {pendingHtml !== null && (
                      <iframe
                        key={pendingHtml.id}
                        ref={pendingFrameRef}
                        className="mp-iframe mp-iframe-pending"
                        aria-hidden="true"
                        tabIndex={-1}
                        title=""
                        sandbox="allow-scripts allow-same-origin"
                        srcDoc={pendingHtml.html}
                        onLoad={() => handlePendingPreviewLoad(pendingHtml.id)}
                      />
                    )}
                  </div>
                )}
                {rendering && renderedHtml !== null && !renderError && (
                  <div className="mp-render-badge" role="status" aria-live="polite">
                    <Spin />
                    <span>{t('updatingPreview')}</span>
                  </div>
                )}
              </div>
            </section>
          )}
          {deck && <div className="mp-workbench-side is-chat">
            {nativeChat ? (
              <section className="mp-pane mp-chat-pane" aria-label="Deck agent chat">
                <div className="mp-pane-head">
                  <div className="mp-pane-title"><span className="mp-chat-mark" aria-hidden="true">✦</span> Agent chat</div>
                  <span className={`mp-agent-state ${chats.active?.running ? 'is-running' : ''}`} aria-live="polite">
                    {chats.active?.running ? 'Working' : chats.active?.ready ? 'Ready' : chats.active?.state === 'idle' ? t('agentIdle') : chats.active?.warming ? t('agentPreparing') : chats.active?.state === 'error' ? 'Unavailable' : t('agentStarting')}
                  </span>
                </div>
                <div className="mp-chat-context" title={deck.path}>
                  {`Talking to the agent about ${deck.name}`}
                  {Object.values(chats.sessions).filter((entry) => entry?.running).length > 1
                    ? ` · ${Object.values(chats.sessions).filter((entry) => entry?.running).length} agents working`
                    : ''}
                </div>
                {chatSetupBar}
                {chats.active?.reference ? (
                  <div className="mp-chat-native">
                    <SessionProvider session={chats.active.reference}>{renderSlot('marp-preview.chat', {})}</SessionProvider>
                  </div>
                ) : (
                  <div className="mp-chat-native-state" role="status">
                    {chats.active?.error ? (
                      <>
                        <span>{`The deck agent could not start: ${chats.active.error}`}</span>
                        <button type="button" className="mp-quiet-button" onClick={() => { void chats.retry(deck.path) }}>{t('retry')}</button>
                      </>
                    ) : chats.active?.state === 'idle' ? (
                      <>
                        <strong>{t('agentIdleTitle')}</strong>
                        <span>{t('agentIdleHint')}</span>
                        <button type="button" className="mp-primary-button" onClick={() => { void chats.start(deck.path) }}>{t('startDeckChat')}</button>
                      </>
                    ) : chats.active?.warming ? t('agentWarming') : t('agentStarting')}
                  </div>
                )}
              </section>
            ) : (
              <AgentChat chats={chats} deck={deck} engine={chats.engine} onCancel={chats.cancel} onPrompt={chats.prompt} labels={warmingLabels} t={t} onStart={chats.start} meta={chatSetupBar} />
            )}
          </div>}
        </div>
      </>
    )
  }

  return (
    <div className="mp-root" ref={rootRef} data-deck-path={deck?.path ?? undefined} data-home-id={home?.id ?? undefined} data-home-state={home ? 'selected' : 'blank'}>
      <style>{styles}</style>
      <header className="mp-topbar" ref={headerRef}>
        <div className="mp-brand">
          <span className="mp-brand-mark"><MarpGlyph size={19} /></span>
          <span className="mp-brand-title">{t('panelTitle')}</span>
        </div>
        {home && (
          <>
            <span className="mp-vsep" aria-hidden="true" />
            <button
              type="button"
              className="mp-files-button mp-home-button"
              onClick={() => { setHomeError(''); setHomeChooserOpen(true) }}
              aria-haspopup="dialog"
              aria-expanded={homeChooserOpen}
              aria-label={t('homeSwitch')}
              title={t('homeButtonTitle', { workspace: home.title })}
            >
              <FilesIcon size={14} />
              <span className="mp-home-button-name">{home.title}</span>
            </button>
            <span className="mp-vsep" aria-hidden="true" />
            <button
              ref={deckButtonRef}
              type="button"
              className="mp-deck-button"
              onClick={() => { if (libraryOpen) closeLibrary(); else openLibraryRef.current?.() }}
              aria-haspopup="dialog"
              aria-expanded={libraryOpen}
            >
              <DeckIcon />
              <span className="mp-deck-button-name">{deck ? deck.name : t('openDeck')}</span>
              <ChevronDownIcon />
            </button>
            <button
              ref={newDeckButtonRef}
              type="button"
              className="mp-files-button mp-newdeck-button"
              onClick={openNewDeckDialog}
              aria-haspopup="dialog"
              aria-expanded={newDeckOpen}
              title={t('newDeck')}
            >
              <PlusIcon size={14} />
              <span className="mp-newdeck-label">{t('newDeck')}</span>
            </button>
            {deck && (
              <button
                ref={filesButtonRef}
                type="button"
                className="mp-files-button"
                aria-expanded={explorerOpen}
                aria-controls="mp-explorer-drawer"
                aria-label={t('openFiles')}
                title={t('openFiles')}
                onClick={() => {
                  if (!explorerOpen && !projectFiles.loaded && !projectFiles.loading) void loadProjectFiles()
                  setExplorerOpen((open) => !open)
                }}
              >
                <FilesIcon size={14} />
                <span className="mp-files-label">{t('filesButton')}</span>
              </button>
            )}
            {deck && (
              <button
                type="button"
                className="mp-files-button mp-terminal-button"
                aria-label={t('openTerminal')}
                aria-busy={terminalOpening || undefined}
                title={terminalOpening ? t('openingTerminal') : t('openTerminal')}
                onClick={() => { void openDeckTerminal() }}
              >
                <TerminalIcon size={14} />
                <span className="mp-files-label">{terminalOpening ? t('openingTerminal') : t('terminalButton')}</span>
              </button>
            )}
            {deck && <span className="mp-deck-path" title={deck.path}>{deck.relativePath}</span>}
          </>
        )}
        <span className="mp-topbar-spacer" />
        {deck && <button type="button" className="mp-theme-control" onClick={() => setCodeTheme((value) => value === 'dark' ? 'light' : 'dark')} title={codeTheme === 'dark' ? t('lightCode') : t('darkCode')} aria-label={codeTheme === 'dark' ? t('lightCode') : t('darkCode')}>{codeTheme === 'dark' ? 'Dark+' : 'Light+'}</button>}
        {deck && (
          <div className="mp-topbar-right">
            <SaveStatus
              label={saveLabel}
              kind={saveKind}
              errorMessage={saveState.status === 'error' ? saveState.message : ''}
              onSave={() => { void saveNowRef.current?.() }}
              onRetry={conflict ? undefined : () => { void saveNowRef.current?.() }}
              saveLabel={t('save')}
              retryLabel={t('retry')}
            />
            <div className="mp-mode-switch" role="group" aria-label={t('layout')}>
              <button type="button" className="mp-mode-button" aria-pressed={mode === 'source'} onClick={() => changeMode('source')}>
                {t('source')}
              </button>
              <button type="button" className="mp-mode-button" aria-pressed={mode === 'split'} onClick={() => changeMode('split')}>
                {t('split')}
              </button>
              <button type="button" className="mp-mode-button" aria-pressed={mode === 'preview'} onClick={() => changeMode('preview')}>
                {t('preview')}
              </button>
            </div>
          </div>
        )}
      </header>
      {home && !libraryOpen && (
        <OpenDeckTray
          t={t}
          paths={selectedTabs}
          state={storeRef.current.openDecksState}
          summaries={recentSummaries}
          activePath={deck?.path}
          activeSlide={activeSlide}
          activeSlideCount={slideCount}
          recent={recent}
          chatStates={chats.sessions}
          onChange={selectTrayDeck}
          onClose={closeTrayDeck}
          onNew={openNewDeckDialog}
          onGithub={openGithubDialog}
          githubButtonRef={githubButtonRef}
          onExport={(format) => { void exportDeck(format) }}
          exporting={exportState.status === 'working'}
        />
      )}
      <div className="mp-shell">
        {explorerOpen && deck && (
          <>
            <button type="button" className="mp-explorer-scrim" aria-label={t('closeFiles')} tabIndex={-1} onClick={() => setExplorerOpen(false)} />
            <div className="mp-explorer-drawer" id="mp-explorer-drawer">
              <DeckExplorer
                t={t}
                workspace={projectFiles.workspace}
                entries={projectFiles.entries}
                truncated={projectFiles.truncated}
                decks={decks}
                loading={projectFiles.loading}
                error={projectFiles.error}
                loaded={projectFiles.loaded}
                activePath={deck.path}
                onRefresh={() => { void Promise.all([loadDeckList(), loadProjectFiles()]) }}
                onPick={(path) => { setExplorerOpen(false); void selectTrayDeck(path) }}
                onClose={() => setExplorerOpen(false)}
              />
            </div>
          </>
        )}
        <div className="mp-content" ref={contentRef}>{content}</div>
      </div>
      {home && homeChooserOpen && (
        <div
          className="mp-overlay mp-home-overlay"
          onMouseDown={(event) => { if (event.target === event.currentTarget && choosingHomeId === null) setHomeChooserOpen(false) }}
        >
          <HomeChooser
            t={t}
            workspaces={homeWorkspaces}
            home={home}
            loading={homeLoading}
            error={homeError}
            choosingId={choosingHomeId}
            onChoose={(workspace) => { void chooseHomeFolder(workspace) }}
            onRefresh={() => { void refreshHomeWorkspaces() }}
            onClose={() => { if (choosingHomeId === null) setHomeChooserOpen(false) }}
          />
        </div>
      )}
      {libraryOpen && (
        <div
          className="mp-overlay"
          ref={overlayRef}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeLibrary() }}
        >
          <div className="mp-overlay-inner">
            <LibraryView
              t={t}
              title={t('deckLibrary')}
              decks={decks}
              recent={recent}
              loading={decksLoading || loadingDeck}
              loaded={decksLoaded}
              error={decksError}
              openError={openError}
              query={libraryQuery}
              onQueryChange={setLibraryQuery}
              onPick={selectDeck}
              onRetry={() => { void loadDeckList() }}
              onClose={closeLibrary}
              overlay
            />
          </div>
        </div>
      )}
      {newDeckOpen && (
        <section
          className="mp-agent-window"
          ref={newDeckOverlayRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mp-newdeck-agent-title"
        >
          <header className="mp-agent-window-head">
            <div className="mp-agent-window-title-group">
              <span className="mp-agent-window-mark" aria-hidden="true">✦</span>
              <div className="mp-agent-window-titles">
                <h2 id="mp-newdeck-agent-title">{t('newDeckTitle')}</h2>
                <p>{t('newDeckAgentSubtitle', { workspace: projectFiles.workspace?.title || 'your home folder' })}</p>
              </div>
            </div>
            <button type="button" className="mp-quiet-button mp-agent-window-back" onClick={closeNewDeckDialog}>
              ← {t('backToPreview')}
            </button>
          </header>
          {newDeckCreated && (
            <div className="mp-agent-created" role="status">
              <span className="mp-agent-created-mark" aria-hidden="true">✦</span>
              <div className="mp-agent-created-copy">
                <strong>{t('newDeckCreatedTitle')}</strong>
                <span title={newDeckCreated.path}>{newDeckCreated.relativePath}</span>
              </div>
              <button type="button" className="mp-primary-button" onClick={() => { void openCreatedNewDeck() }}>
                {t('openCreatedDeck')}
              </button>
            </div>
          )}
          <div className={`mp-agent-window-body${newDeckWorksheet ? ' is-worksheet' : ''}`} data-worksheet={newDeckWorksheet ? 'true' : undefined}>
            {newDeckWorksheet && (
              <section className="mp-worksheet-pdf-pane" aria-label={t('worksheetPreview')}>
                <div className="mp-worksheet-pdf-head">
                  <span className="mp-worksheet-pdf-badge" aria-hidden="true">PDF</span>
                  <strong className="mp-worksheet-pdf-title">{t('worksheetPreview')}</strong>
                  <span className="mp-worksheet-pdf-name" title={newDeckWorksheet.path}>{newDeckWorksheet.name}</span>
                </div>
                <div className="mp-worksheet-pdf-hint">{t('worksheetPreviewHint')}</div>
                <div className="mp-worksheet-pdf-stage">
                  <iframe
                    key={`${newDeckWorksheet.path}:${newDeckWorksheet.mtimeMs}:${newDeckWorksheet.size}`}
                    className="mp-worksheet-pdf-frame"
                    src={worksheetPreviewUrl(newDeckWorksheet)}
                    title={t('worksheetPreview')}
                  />
                </div>
              </section>
            )}
            <div className="mp-agent-window-chat" aria-label={t('newDeckTitle')}>
              {nativeChat ? (
                newDeckAgent.reference ? (
                  <SessionProvider session={newDeckAgent.reference}>{renderSlot('marp-preview.newdeck-chat', {})}</SessionProvider>
                ) : (
                  <div className="mp-agent-window-starting" role="status">
                    {newDeckAgent.error ? (
                      <>
                        <AlertIcon size={17} />
                        <span>{t('newDeckAgentStartFailed', { message: newDeckAgent.error })}</span>
                        <button type="button" className="mp-quiet-button" onClick={newDeckAgent.retry}>{t('retry')}</button>
                      </>
                    ) : (
                      <>
                        <Spin />
                        <span>{newDeckAgent.state === 'starting' ? t('startingDeckAgent') : newDeckAgent.state === 'warming' ? t('agentWarming') : t('loadingAgent')}</span>
                      </>
                    )}
                  </div>
                )
              ) : (
                <div className="mp-agent-window-starting">
                  <span>{t('newDeckAgentUnavailable')}</span>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
      {githubOpen && (
        <div
          className="mp-overlay mp-github-overlay"
          ref={githubOverlayRef}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeGithubDialog() }}
        >
          <GithubSyncDialog
            t={t}
            onClose={closeGithubDialog}
            workspaceId={deck?.workspaceId ?? projectFiles.workspace?.id ?? null}
            beforeSync={async () => (await saveNowRef.current?.()) !== false}
          />
        </div>
      )}
    </div>
  )
}

function MarpPanelIcon({ size = 16 }) {
  return (
    <span style={{ display: 'inline-grid', placeItems: 'center', width: size, height: size }}>
      <MarpGlyph size={size} />
    </span>
  )
}

// The panel is a normal Client plugin: its chat services must be declared
// here before Cordis permits us to read ctx.remote.session / ctx.sessions.
// Without this declaration the installed Client throws on `remote.session`.
export const inject = ['slots', 'locale', 'sessions', 'remote', 'remote.session', 'remote.agentPresets', 'modelDirectories', 'conversation', 'uiWorkspace']

/**
 * Client plugin entry.
 * @param {any} ctx
 */
export function apply(ctx) {
  ctx.effect(
    () => ctx.locale.register(NS, { en, zh }),
    'marp-live-preview: dictionaries',
  )
  const t = ctx.locale.bind(NS)

  const conversationInjected = {
    openWorkspace: (workspaceId, adopt) => ctx.uiWorkspace.openWorkspace(workspaceId, adopt),
  }

  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    children: {
      'marp-preview.chat': { kind: 'single', scope: 'session', inject: conversationInjected },
      'marp-preview.newdeck-chat': { kind: 'single', scope: 'session', inject: conversationInjected },
    },
    inject: () => ({ t, chatServices: () => ctx }),
  }, MarpPanel)), 'marp-live-preview: main panel')

  ctx.effect(() => ctx.slots.inject('marp-preview.chat', () => ctx.slots.register({
    name: 'marp-preview.chat',
  }, DeckConversationHost)), 'marp-live-preview: embedded deck chat')

  ctx.effect(() => ctx.slots.inject('marp-preview.newdeck-chat', () => ctx.slots.register({
    name: 'marp-preview.newdeck-chat',
  }, NewDeckConversationHost)), 'marp-live-preview: new deck chat')

  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 12,
    label: () => t('sidebarTitle'),
  }, MarpPanelIcon)), 'marp-live-preview: sidebar entry')
}
