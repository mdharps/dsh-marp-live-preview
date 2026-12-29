import { createMarpPreviewHandler } from './lib/api.js'
import { API_PREFIX } from './lib/deck-service.js'
import { createAgentWarmup } from './lib/agent-warmup.js'
import { createGuidanceDelivery } from './lib/guidance-delivery.js'

/** @type {string[]} */
export const inject = ['webServer', 'agents', 'tools']

/**
 * Host half of the Marp live preview.
 *
 * The browser half is a normal DSH Client module. This half only exposes a
 * same-origin, authenticated API for choosing a deck home folder, listing its
 * decks, reading and atomically saving a deck, and compiling Marp HTML. A new
 * profile starts with no home selected, so the panel opens blank.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ guidanceManifestPath?: string, guidance?: boolean }} [config]
 */
export function apply(ctx, config = {}) {
  // Scoped, manifest-driven guidance for chats launched from this panel. The
  // session registry below is what keeps this feature off unrelated DSH chats;
  // workspaces without a manifest are unaffected. Set guidance:false to turn
  // the whole feature off without removing the plugin.
  const guidance = config?.guidance === false
    ? null
    : createGuidanceDelivery({
        manifestPath: typeof config?.guidanceManifestPath === 'string' ? config.guidanceManifestPath : 'context/harness-manifest.json',
        logger: ctx.logger,
      })
  const handler = createMarpPreviewHandler({
    initialHomeWorkspaceId: null,
    warmSession: createAgentWarmup({
      getAgent: (sessionId) => ctx.agents.get(sessionId),
    }),
    registerSession: (sessionId) => guidance?.markSession(sessionId) ?? false,
    getWorkspaces: () => {
      const registry = ctx.get('workspaceRegistry')
      const registered = typeof registry?.list === 'function' ? registry.list() : []
      if (registered.length > 0) {
        // DSH 0.4 workspaces own an environment rather than a direct path:
        // resolve the main directory of the default environment. The old
        // direct `path` is kept only as a fallback for older/synthetic hosts.
        const mainDirectory = (workspace) => {
          if (typeof workspace?.path === 'string' && workspace.path) return workspace.path
          const environments = registry?.environments
          if (typeof environments?.mainDirectory !== 'function' || typeof workspace?.defaultEnvironmentId !== 'string') return ''
          try {
            return environments.mainDirectory(workspace.defaultEnvironmentId)
          } catch {
            return ''
          }
        }
        return registered
          .map((workspace) => ({
            id: String(workspace.id),
            title: workspace.title,
            path: mainDirectory(workspace),
          }))
          .filter((workspace) => typeof workspace.path === 'string' && workspace.path.length > 0)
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

  if (guidance) {
    // The pre-step listener always calls next() first and only touches sessions
    // this panel registered. The tool is globally registered by DSH but refuses
    // calls outside those sessions; no system-prompt or other agent context is
    // added and the wider DSH profile is otherwise unchanged.
    ctx.on('agent/pre-step', guidance.preStep, { prepend: true })
    ctx.on('session/event', guidance.onSessionEvent)
    ctx.tools?.register?.(guidance.tool)
  }

  // The deck chat is a native DSH conversation. Before the composer is exposed,
  // the client asks this Host to run one plugin-owned readiness turn; DSH's
  // built-in agent-instructions source loads the workspace AGENTS.md chain for
  // that first request and the agent reads/obeys it before any user input.
  // For an opt-in workspace manifest, registered deck chats additionally get a
  // scoped per-turn guidance packet at pre-step (selected recipe + target
  // context). Unregistered DSH chats, and workspaces without the manifest, are
  // unchanged; there is still no addressee wrapper or seeded New deck brief.
}
