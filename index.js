import { createMarpPreviewHandler } from './lib/api.js'
import { API_PREFIX } from './lib/deck-service.js'

/** @type {string[]} */
export const inject = ['webServer']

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

  // The deck chat is an untouched native DSH conversation. The plugin supplies
  // no prompt context, user-message hook, addressee wrapper or seeded prompt.
  // Sessions are created with the deck's workspaceId, so DSH's built-in
  // agent-instructions source reads the workspace AGENTS.md chain on the first
  // request; the plugin does not duplicate or supplement it here.
}
