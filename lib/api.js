import { API_PREFIX, ApiError, createDeckService } from './deck-service.js'
import { openTerminalWindow } from './terminal.js'
import { createGitService } from './git-service.js'
import { createExportService } from './export-service.js'
import { probeGuidance } from './guidance-probe.js'
import { loadChecksManifest, runDeckChecks } from './deck-checks.js'

const MAX_BODY_BYTES = 5 * 1024 * 1024

/** @param {import('node:http').ServerResponse} res @param {number} status @param {Record<string, unknown>} payload */
function sendJson(res, status, payload) {
  if (res.headersSent) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(body)
}

/** @param {import('node:http').IncomingMessage} req */
async function readJson(req) {
  let received = 0
  let tooLarge = false
  const chunks = []
  for await (const chunk of req) {
    received += chunk.length
    if (received > MAX_BODY_BYTES) {
      tooLarge = true
      continue
    }
    chunks.push(chunk)
  }
  if (tooLarge) throw new ApiError(413, 'request_too_large', 'The request is too large.')
  let value
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body must be valid JSON.')
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'invalid_request', 'The request body must be a JSON object.')
  }
  return value
}

/** @param {import('node:http').ServerResponse} res @param {Buffer} buffer @param {string} contentType @param {boolean} cacheable @param {boolean} headOnly */
function sendBuffer(res, buffer, contentType, cacheable, headOnly) {
  const standaloneDocument = contentType.startsWith('text/html')
  const isolation = standaloneDocument
    ? "sandbox allow-scripts allow-forms; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:;"
    : ''
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    'Cache-Control': cacheable ? 'private, max-age=86400' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...(isolation ? { 'Content-Security-Policy': isolation } : {}),
  })
  res.end(headOnly ? undefined : buffer)
}

/**
 * Build the Node HTTP handler mounted at /api/marp-preview.
 * @param {{
 *   getWorkspaces: () => Array<{id:string,title?:string,path:string}> | Promise<Array<{id:string,title?:string,path:string}>>,
 *   initialHomeWorkspaceId?: string | null,
 *   warmSession?: (sessionId: string) => Promise<{ok:boolean, warmed?:boolean, code?:string, message?:string}>,
 *   registerSession?: (sessionId: string) => boolean,
 *   onError?: (error: unknown) => void,
 *   openTerminal?: (directory: string) => Promise<{launcher: string}> | {launcher: string},
 *   git?: Pick<ReturnType<typeof createGitService>, 'status'|'startLogin'|'cancelLogin'|'publish'|'push'|'pull'|'dispose'>,
 *   exportService?: Pick<ReturnType<typeof createExportService>, 'exportDeck'|'dispose'>,
 * }} options
 */
export function createMarpPreviewHandler({ getWorkspaces, initialHomeWorkspaceId = undefined, warmSession, registerSession, onError, openTerminal = openTerminalWindow, git, exportService }) {
  // The installed plugin explicitly starts with `null`: no home folder is
  // assumed, scanned or exposed until the user chooses one. Direct API callers
  // (the synthetic renderer) may leave this undefined for the full fixture set.
  let selectedHomeId = initialHomeWorkspaceId
  const decks = createDeckService({ getWorkspaces, getHomeWorkspaceId: () => selectedHomeId })
  // Browser Git operations always target the registered slide-deck workspace.
  // The explicit-root plugin-repository mode remains available to development
  // and tests, but is never selected implicitly by the HTTP handler.
  const gitService = git ?? createGitService({
    resolveWorkspace: async (workspaceId) => {
      const list = await decks.workspaces()
      if (workspaceId) return list.find((workspace) => workspace.id === workspaceId) ?? null
      return list[0] ?? null
    },
  })
  const exporter = exportService ?? createExportService({ decks })

  async function selectedWorkspace() {
    const list = await decks.workspaces()
    return Array.isArray(list) && list.length > 0 ? list[0] : null
  }

  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  const marpPreviewHandler = async function marpPreviewHandler(req, res) {
    const method = (req.method ?? 'GET').toUpperCase()
    const requestUrl = new URL(req.url ?? '/', 'http://localhost')
    const pathname = requestUrl.pathname

    if (pathname !== API_PREFIX && !pathname.startsWith(`${API_PREFIX}/`)) {
      sendJson(res, 404, { ok: false, code: 'not_found', message: 'Unknown Marp preview endpoint.' })
      return
    }

    const route = pathname.slice(API_PREFIX.length) || '/'

    try {
      if (route === '/home') {
        if (method === 'GET') {
          const available = await decks.availableWorkspaces()
          const home = typeof selectedHomeId === 'string'
            ? available.find((workspace) => workspace.id === selectedHomeId) ?? null
            : null
          sendJson(res, 200, { ok: true, home, workspaces: available })
          return
        }
        if (method === 'POST') {
          const payload = await readJson(req)
          const available = await decks.availableWorkspaces()
          if (payload.workspaceId === null) {
            selectedHomeId = null
            sendJson(res, 200, { ok: true, home: null, workspaces: available })
            return
          }
          if (typeof payload.workspaceId !== 'string' || payload.workspaceId.trim() === '') {
            throw new ApiError(400, 'invalid_home', 'Choose a home folder from the available DSH workspaces.')
          }
          const home = available.find((workspace) => workspace.id === payload.workspaceId) ?? null
          if (!home) {
            throw new ApiError(404, 'home_not_found', 'That home folder is no longer available in DSH. Choose another folder.')
          }
          selectedHomeId = home.id
          sendJson(res, 200, { ok: true, home, workspaces: available })
          return
        }
        sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET or POST for this endpoint.' })
        return
      }

      if (route === '/decks') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, ...(await decks.listDecks()) })
        return
      }

      if (route === '/guidance') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        const workspace = await selectedWorkspace()
        if (!workspace) {
          sendJson(res, 200, { ok: true, guidance: null })
          return
        }
        sendJson(res, 200, {
          ok: true,
          workspace: { id: workspace.id, title: workspace.title },
          guidance: await probeGuidance(workspace.path),
        })
        return
      }

      if (route === '/checks') {
        if (method === 'GET') {
          const workspace = await selectedWorkspace()
          if (!workspace) {
            sendJson(res, 200, { ok: true, configured: false, label: '', checks: [] })
            return
          }
          const manifest = await loadChecksManifest(workspace.path)
          sendJson(res, 200, {
            ok: true,
            configured: manifest.checks.length > 0,
            label: manifest.label,
            checks: manifest.checks.map((check) => ({ id: check.id, label: check.label })),
          })
          return
        }
        if (method === 'POST') {
          const payload = await readJson(req)
          const deck = await decks.readDeck(payload.path)
          const workspace = (await decks.workspaces()).find((entry) => entry.id === deck.workspaceId) ?? null
          if (!workspace) throw new ApiError(404, 'workspace_not_found', 'That deck workspace is no longer selected.')
          const outcome = await runDeckChecks(workspace.path, deck.path)
          sendJson(res, 200, {
            ok: true,
            deck: { path: deck.path, relativePath: deck.relativePath, workspaceId: deck.workspaceId },
            ...outcome,
          })
          return
        }
        sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET or POST for this endpoint.' })
        return
      }

      if (route === '/session-register') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        if (typeof payload.sessionId !== 'string' || payload.sessionId.trim() === '') {
          throw new ApiError(400, 'invalid_session', 'Choose an active chat Session to register.')
        }
        if (typeof registerSession !== 'function') {
          // Older/synthetic Host builds do not mount guidance routing. The
          // client call is best-effort, so acknowledge it as a no-op instead of
          // surfacing a console error in an otherwise healthy chat.
          sendJson(res, 200, { ok: true, registered: false })
          return
        }
        registerSession(payload.sessionId.trim())
        sendJson(res, 200, { ok: true, registered: true })
        return
      }

      if (route === '/session-warmup') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        if (typeof payload.sessionId !== 'string' || payload.sessionId.trim() === '') {
          throw new ApiError(400, 'invalid_session', 'Choose an active chat Session to prepare.')
        }
        if (typeof warmSession !== 'function') {
          sendJson(res, 503, { ok: false, code: 'warmup_unavailable', message: 'This Host build cannot prepare the agent before input.' })
          return
        }
        let result
        try {
          result = await warmSession(payload.sessionId.trim())
        } catch (error) {
          sendJson(res, 502, { ok: false, code: 'warmup_failed', message: error?.message || String(error) })
          return
        }
        if (!result?.ok) {
          const status = result?.code === 'session_not_found' ? 404 : 502
          sendJson(res, status, {
            ok: false,
            code: result?.code || 'warmup_failed',
            message: result?.message || 'The agent could not finish reading AGENTS.md.',
          })
          return
        }
        // Strict-mode chats and pre-read templates are launched by this panel;
        // remember them so automatic manifest guidance applies on their turns.
        if (typeof registerSession === 'function') registerSession(payload.sessionId.trim())
        sendJson(res, 200, { ok: true, warmed: true })
        return
      }

      if (route === '/files') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, ...(await decks.listFiles()) })
        return
      }

      if (route === '/pdf') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        const pdf = await decks.readPdf(requestUrl.searchParams.get('path') ?? '')
        sendBuffer(res, pdf.buffer, pdf.contentType, false, method === 'HEAD')
        return
      }

      if (route === '/new-deck') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 201, { ok: true, ...(await decks.createDeck({ path: payload.path })) })
        return
      }

      if (route === '/example') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, ...(await decks.createExampleDeck()) })
        return
      }

      if (route === '/deck') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, deck: await decks.readDeck(requestUrl.searchParams.get('path') ?? '') })
        return
      }

      if (route === '/revision') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, ...(await decks.revisionOf(requestUrl.searchParams.get('path') ?? '')) })
        return
      }

      if (route === '/watch') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        const requestedPath = requestUrl.searchParams.get('path') ?? ''
        // This is a long-lived EventSource response. Polling remains as a
        // convergence fallback; a small poll also makes the stream resilient to
        // network proxies that buffer small chunks.
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
          'X-Content-Type-Options': 'nosniff',
        })
        const controller = new AbortController()
        const send = (event, payload) => {
          if (res.writableEnded || res.destroyed) return
          try {
            res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
          } catch {
            controller.abort()
          }
        }
        res.on('close', () => {
          controller.abort()
          // close() is not guaranteed to fire after every transport error;
          // ending the response dereferences its listeners and timers.
          if (!res.writableEnded) res.end()
        })
        // For a streaming response, IncomingMessage 'close' also marks the
        // request body being drained, not necessarily a disconnected client.
        // The ServerResponse close is the reliable lifecycle event.
        try {
          await decks.watchDeck(requestedPath, {
            signal: controller.signal,
            onUpdate: (result) => send('revision', result),
            onError: (error) => {
              if (error instanceof ApiError) {
                send('failure', { code: error.code, message: error.message })
                if (!res.writableEnded) res.end()
              } else {
                send('warning', { message: error instanceof Error ? error.message : 'Watcher event failed.' })
              }
            },
          })
        } catch (error) {
          if (error instanceof ApiError) {
            send('failure', { code: error.code, message: error.message })
            res.end()
          } else {
            controller.abort()
          }
        }
        return
      }

      if (route === '/render') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, {
          ok: true,
          ...(await decks.renderDeck({ path: payload.path, content: payload.content, baseRenderId: payload.baseRenderId })),
        })
        return
      }

      if (route === '/recent') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, { ok: true, decks: await decks.recentDecks(payload.paths) })
        return
      }

      if (route === '/export') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, await exporter.exportDeck({
          path: payload.path,
          format: payload.format,
          content: payload.content,
          autoOpen: payload.autoOpen !== false,
        }))
        return
      }

      if (route === '/save') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, {
          ok: true,
          ...(await decks.saveDeck({
            path: payload.path,
            content: payload.content,
            expectedRevision: payload.expectedRevision,
          })),
        })
        return
      }

      if (route === '/terminal') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        const directory = await decks.terminalDirectory(payload.path)
        try {
          const result = await openTerminal(directory)
          sendJson(res, 200, { ok: true, directory, launcher: result?.launcher ?? 'terminal' })
        } catch (error) {
          onError?.(error)
          throw new ApiError(503, 'terminal_unavailable', 'A terminal window could not be opened.', {
            reason: error instanceof Error ? error.message : String(error),
          })
        }
        return
      }

      if (route === '/git/status') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        sendJson(res, 200, await gitService.status({ workspaceId: requestUrl.searchParams.get('workspaceId') ?? undefined }))
        return
      }

      if (route === '/git/login') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, ...(await gitService.startLogin()) })
        return
      }

      if (route === '/git/login/cancel') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        sendJson(res, 200, { ok: true, ...gitService.cancelLogin() })
        return
      }

      if (route === '/git/publish') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, await gitService.publish({
          name: payload.name,
          private: payload.private !== false,
          description: payload.description,
          message: payload.message,
        }))
        return
      }

      if (route === '/git/push') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, await gitService.push({
          message: payload.message,
          workspaceId: payload.workspaceId,
          includeUntracked: payload.includeUntracked === true,
        }))
        return
      }

      if (route === '/git/pull') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use POST for this endpoint.' })
          return
        }
        const payload = await readJson(req)
        sendJson(res, 200, await gitService.pull({ workspaceId: payload.workspaceId }))
        return
      }

      if (route.startsWith('/katex-fonts/')) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        const font = await decks.readKatexFont(decodeURIComponent(route.slice('/katex-fonts/'.length)))
        sendBuffer(res, font.buffer, font.contentType, true, method === 'HEAD')
        return
      }

      if (route.startsWith('/assets/')) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Use GET for this endpoint.' })
          return
        }
        const tail = route.slice('/assets/'.length)
        const separator = tail.indexOf('/')
        if (separator <= 0 || separator === tail.length - 1) {
          throw new ApiError(404, 'asset_not_found', 'That asset could not be found.')
        }
        // The workspace id is already percent-encoded in the asset URL. Decode
        // it once here; path segments stay encoded for the service to decode.
        const workspaceId = decodeURIComponent(tail.slice(0, separator))
        const asset = await decks.readAsset(workspaceId, tail.slice(separator + 1))
        sendBuffer(res, asset.buffer, asset.contentType, false, method === 'HEAD')
        return
      }

      sendJson(res, 404, { ok: false, code: 'not_found', message: 'Unknown Marp preview endpoint.' })
    } catch (error) {
      if (error instanceof ApiError) {
        sendJson(res, error.status, {
          ok: false,
          code: error.code,
          message: error.message,
          ...error.details,
        })
        return
      }
      onError?.(error)
      sendJson(res, 500, {
        ok: false,
        code: 'internal_error',
        message: error instanceof Error ? error.message : 'The Marp preview service failed.',
      })
    }
  }
  marpPreviewHandler.disposeGit = () => gitService.dispose?.()
  marpPreviewHandler.dispose = () => {
    marpPreviewHandler.disposeGit()
    exporter.dispose?.()
  }
  return marpPreviewHandler
}
