import fs from 'node:fs'
import path from 'node:path'

/**
 * Append-only local JSONL telemetry for guidance selection, injection, on-demand
 * tool calls, and durable session phase events. It never stores prompt text or
 * guidance bodies; only ids, timings, sizes, paths, and tool names.
 */
export class GuidanceMetrics {
  constructor({ file } = {}) {
    this.file = file || null
    this.failures = 0
  }

  enabled() {
    return Boolean(this.file)
  }

  write(event) {
    if (!this.file) return
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      fs.appendFileSync(this.file, `${JSON.stringify({ ts: new Date().toISOString(), ...event })}\n`, 'utf8')
    } catch {
      this.failures += 1
    }
  }
}

/** Resolve the active metrics destination for one workspace. */
export function metricsFileFor({ workspaceRoot, manifest, config = {} }) {
  const configured = config.metricsFile ?? process.env.DSH_GUIDANCE_METRICS ?? manifest?.telemetry?.file
  if (!configured) return null
  return path.isAbsolute(configured) ? configured : path.resolve(workspaceRoot, configured)
}
