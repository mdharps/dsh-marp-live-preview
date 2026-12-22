import { createMarpPreviewHandler } from './lib/api.js'
import { API_PREFIX } from './lib/deck-service.js'
import { createAgentWarmup } from './lib/agent-warmup.js'

/** @type {string[]} */
export const inject = ['webServer', 'agents']

/**
 * Host half of the Marp live preview.
 *
 * The browser half is a normal DSH Client module. This half only exposes a
 * same-origin, authenticated API for choosing a deck home folder, listing its
 * decks, reading and atomically saving a deck, and compiling Marp HTML. A new
 * profile starts with no home selected, so the panel opens blank.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const handler = createMarpPreviewHandler({
    initialHomeWorkspaceId: null,
    warmSession: createAgentWarmup({
      getAgent: (sessionId) => ctx.agents.get(sessionId),
    }),
    getWorkspaces: () => {
      const registry = ctx.get('workspaceRegistry')
      const registered = typeof registry?.list === 'function' ? registry.list() : []
      if (registered.length > 0) {
        return registered.map((workspace) => ({
          id: String(workspace.id),
          title: workspace.title,
          path: workspace.path,
        }))
      }

      // Profiles without the workspace registry still offer the default
      // working directory as a candidate home. It is never selected implicitly.
      const workingDirectory = ctx.get('workingDirectory')
      if (typeof workingDirectory?.defaultDirectory === 'string') {
        return [{
          id: 'default-working-directory',
          title: 'Workspace',
          path: workingDirectory.defaultDirectory,
        }]
      }
      return []
    },
    onError: (error) => {
      ctx.logger?.error?.(error)
    },
  })

  ctx.effect(
    () => {
      const unregister = ctx.webServer.register({
        kind: 'prefix',
        path: API_PREFIX,
        handler,
      })
      return () => {
        unregister?.()
        handler.dispose?.()
      }
    },
    'marp-live-preview: authenticated API routes',
  )

  // The deck chat is a native DSH conversation. Before the composer is exposed,
  // the client asks this Host to run one plugin-owned readiness turn; DSH's
  // built-in agent-instructions source loads the workspace AGENTS.md chain for
  // that first request and the agent reads/obeys it before any user input.
  // There is no prompt context, user-message hook, addressee wrapper or seeded
  // New deck brief here.
}
