import React from 'react'

const h = React.createElement

/**
 * The official Conversation factory gives a Chat host a fixed View. The deck
 * pane always uses Chat; the New deck view only needs the blank-session hero
 * until the first prompt turns it into an ordinary active conversation.
 */
export function FixedChatConversationView({ renderSlot }) {
  return h(React.Fragment, null, renderSlot('conversation.session', { view: 'chat' }))
}

/**
 * Existing-deck chat: use the shipped conversation body and composer, but keep
 * the composer docked from the first moment. An empty deck conversation has a
 * compact Speak-up prompt in our pane header instead of replacing the narrow
 * sidebar with the full-size New Session hero and its Workspace picker.
 */
export function DeckConversationHost({ renderFactorySlot, openWorkspace }) {
  return renderFactorySlot('conversation.content', {
    variant: 'embedded',
    phase: 'active',
    hero: false,
    onWorkspaceSelected: openWorkspace,
  }, { slots: { views: FixedChatConversationView } })
}

/**
 * New deck: exactly the shipped Conversation hero/composer, including the
 * workspace binding, attachments, @ references, model/permission selectors,
 * queue/steer behavior, approvals and Markdown/tool/reasoning transcript. The
 * phase mirrors the official embedded Conversation example.
 */
export function NewDeckConversationHost(props) {
  const {
    sessionId, useSession, useConversation, useSessions,
    renderFactorySlot, openWorkspace,
  } = props
  const session = useSession((value) => value)
  const conversation = useConversation((value) => value)
  const summaryBlank = useSessions((state) => state.byId[sessionId]?.blank)
  const active = conversation.activeTargets.size > 0
    || (!session.blank && !session.awaitingFirstTurn)
    || session.running
  const shellPhase = active ? 'active' : session.promptAttempted ? 'engaging' : 'blank'
  const settling = shellPhase === 'blank' && session.openState === 'loading' && summaryBlank !== true
  const hero = shellPhase === 'blank' && (session.openState === 'open' || summaryBlank === true)
  const phase = settling ? 'settling' : hero ? 'hero' : 'active'
  return renderFactorySlot('conversation.content', {
    variant: 'embedded',
    phase,
    hero,
    onWorkspaceSelected: openWorkspace,
  }, { slots: { views: FixedChatConversationView } })
}
