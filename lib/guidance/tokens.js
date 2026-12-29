/**
 * Lightweight, deterministic token estimate used for budgets and telemetry.
 * No provider tokenizer is assumed: four characters per token is a practical
 * conservative approximation for mixed Markdown/code guidance. The same
 * estimator is used by tools/check-guidance.py so authoring budgets and
 * runtime metrics agree.
 * @param {string} text
 * @returns {number}
 */
export function estimateTokens(text) {
  if (typeof text !== 'string' || text.length === 0) return 0
  return Math.ceil(text.length / 4)
}

/** @param {string} text @param {number} maxTokens */
export function truncateToTokens(text, maxTokens) {
  const value = String(text ?? '')
  if (!Number.isFinite(maxTokens) || maxTokens <= 0) return { text: '', tokens: 0, truncated: value.length > 0 }
  const current = estimateTokens(value)
  if (current <= maxTokens) return { text: value, tokens: current, truncated: false }
  // Reserve a line for the explicit truncation notice, then cut at a line
  // boundary where possible so fenced/structured guidance is less mangled.
  const notice = '\n\n[guidance truncated: entry exceeds its declared token budget; read the source file or request a section with guidance_load]'
  const noticeTokens = estimateTokens(notice)
  const charBudget = Math.max(0, (maxTokens - noticeTokens) * 4)
  let cut = value.slice(0, charBudget)
  const lastBreak = cut.lastIndexOf('\n\n')
  if (lastBreak > charBudget * 0.6) cut = cut.slice(0, lastBreak)
  const out = cut + notice
  return { text: out, tokens: estimateTokens(out), truncated: true }
}
