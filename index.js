import { createMarpPreviewHandler } from './lib/api.js'
import { API_PREFIX } from './lib/deck-service.js'
import { randomUUID } from 'node:crypto'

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
  /** @type {Map<string, {path:string,relativePath:string,workspaceTitle:string}>} */
  const deckSessionContexts = new Map()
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
    setSessionDeck: (sessionId, context) => {
      if (context === null) deckSessionContexts.delete(sessionId)
      else deckSessionContexts.set(sessionId, context)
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

  // Native DSH chat replaces our old hand-written prompt wrapper. Keep the
  // deck context model-only: it follows the real human message into the model
  // request without cluttering the standard transcript or breaking its
  // attachment / @ mention / queue behavior.
  ctx.on('agent/pre-step', async ({ agent }, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    const deck = deckSessionContexts.get(agent.id)
    if (!deck) return decision
    const messages = []
    for (const message of decision.messages) {
      messages.push(message)
      if (message.source?.kind !== 'user') continue
      messages.push({
        id: `marp-live-context-${randomUUID()}`,
        role: 'user',
        // A normal user-role context block: DSH prompt assembly always carries
        // it to the model, while agent/pre-step messages are not persisted in
        // the human-visible transcript. (The built-in runtime-context source
        // is reserved for DSH's own current-session reminder.)
        source: { kind: 'user' },
        content: [{
          type: 'text',
          text: [
            '<marp-live-context>',
            'This conversation is the coding-agent chat embedded in the Marp Live Preview.',
            `The active deck is ${deck.relativePath} in ${deck.workspaceTitle}.`,
            'Treat "this deck" as that file and its linked assets. Treat "this slide" as the slide the user explicitly names or selects; if they say "this slide" without naming or selecting one, ask which slide instead of guessing.',
            'Edit this deck unless the user explicitly asks for another file or a new deck. Follow the repository instructions and do not overwrite unrelated decks.',
            '</marp-live-context>',
          ].join('\n'),
        }],
      })
    }
    return { ...decision, messages }
  })
}
