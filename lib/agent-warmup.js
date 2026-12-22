import { randomUUID } from 'node:crypto'

/** Durable source kind for the plugin-owned pre-input readiness turn. */
export const WARMUP_SOURCE_KIND = 'marp-live-warmup'

/**
 * The only thing the plugin says before the user's first message: point the
 * agent at the repository's AGENTS.md files and let it finish reading them.
 * DSH's own agent-instructions source contributes the actual guidance.
 */
export const WARMUP_PROMPT = [
  'Before any user request is accepted: read and obey every applicable AGENTS.md file in this repository, including nested AGENTS.md files.',
  'Do not edit files or begin any other work yet.',
  'When you have read and understood the guidance, reply with exactly: Ready.',
].join(' ')

/**
 * Create the Host-side readiness step shared by deck chats and New deck.
 *
 * A normal model turn is intentional: DSH's built-in agent-instructions source
 * only loads AGENTS.md at the first eligible pre-step. This turn supplies that
 * step before the composer is exposed, then waits until the agent is idle and
 * verifies that the turn completed. The readiness message uses a non-user
 * source, so it never appears as a user-authored prompt or wakes with a human
 * message identity.
 *
 * @param {{
 *   getAgent: (sessionId: string) => any,
 *   newId?: () => string,
 *   prompt?: string,
 * }} options
 */
export function createAgentWarmup({ getAgent, newId = () => randomUUID(), prompt = WARMUP_PROMPT }) {
  /**
   * Run the pre-input AGENTS.md readiness turn for one ordinary DSH Session.
   * @param {string} sessionId
   * @returns {Promise<{ok:true,warmed:true}|{ok:false,code:'session_not_found'|'warmup_failed',message:string}>}
   */
  return async function warmSession(sessionId) {
    const agent = getAgent(sessionId)
    if (!agent || typeof agent.followup !== 'function' || typeof agent.whenIdle !== 'function') {
      return { ok: false, code: 'session_not_found', message: 'That chat session is not ready yet.' }
    }
    const beforeSeq = Number.isInteger(agent.session?.seq) ? agent.session.seq : 0
    const message = {
      id: String(newId()),
      role: 'user',
      content: [{ type: 'text', text: prompt }],
      source: { kind: WARMUP_SOURCE_KIND },
    }
    try {
      agent.followup(message)
      await agent.whenIdle()
    } catch (error) {
      return { ok: false, code: 'warmup_failed', message: error?.message || String(error) }
    }
    const events = typeof agent.session?.snapshotEvents === 'function'
      ? agent.session.snapshotEvents(beforeSeq)
      : []
    const turnEnds = events.filter((event) => event.type === 'turn/end')
    const lastEnd = turnEnds.at(-1)
    if (lastEnd?.data?.reason?.kind !== 'completed') {
      const reason = lastEnd?.data?.reason
      const detail = reason?.kind === 'error'
        ? (reason.error?.message || reason.error?.code || 'model error')
        : (reason?.kind || 'no turn completed')
      return { ok: false, code: 'warmup_failed', message: `The agent could not finish reading AGENTS.md (${detail}).` }
    }
    return { ok: true, warmed: true }
  }
}
