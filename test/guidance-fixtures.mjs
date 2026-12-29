import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export async function tempDir(t, prefix = 'marp-guidance-') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  return dir
}

/** Write a map of relative path -> contents under a fresh temp directory. */
export async function makeWorkspace(t, files) {
  const root = await tempDir(t)
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, ...relative.split('/'))
    await fs.mkdir(path.dirname(absolute), { recursive: true })
    await fs.writeFile(absolute, content, 'utf8')
  }
  return root
}

export const baseManifest = (overrides = {}) => ({
  version: 1,
  guidanceRoots: ['AGENTS.md', 'context'],
  telemetry: { file: '.harness/guidance-metrics.jsonl' },
  target: {
    deckGlobs: ['lessons/**/*.md'],
    ignoreGlobs: ['renders/**'],
    contextCommand: [process.execPath, 'tools/context.mjs', '{deck}', '--slides', '{slides}'],
    contextTimeoutMs: 5000,
    maxSlides: 4,
    maxTokens: 1200,
  },
  verification: { command: ['py', 'tools/check-deck.py', '{deck}', '--slides', '{slides}'] },
  core: { id: 'core', role: 'core', title: 'Core', always: true, sources: ['AGENTS.md'], triggers: [], maxTokens: 500 },
  recipes: [],
  onDemand: [],
  referenceOnly: [],
  deprecated: [],
  ...overrides,
})

/** A tiny repository-owned context command used by target-resolution tests. */
export async function writeFakeContext(root) {
  const script = [
    "import fs from 'node:fs'",
    "const args = process.argv.slice(2)",
    "const deck = args[0]",
    "const slidesArg = args.includes('--slides') ? args[args.indexOf('--slides') + 1] : ''",
    "const wanted = new Set(slidesArg ? slidesArg.split(',').filter(Boolean).map(Number) : [])",
    "const text = fs.readFileSync(deck, 'utf8')",
    "const parts = text.split(/^---$/m).map((part) => part.trim()).filter(Boolean)",
    "console.log(`${deck}: ${parts.length} rendered slides`)",
    "parts.forEach((part, index) => {",
    "  const heading = part.split(/\\r?\\n/).find((line) => /^#{1,3}\\s/.test(line)) || '(untitled)'",
    "  console.log(`  ${index + 1}  ${heading}`)",
    "})",
    "for (const number of [...wanted].sort((a, b) => a - b)) {",
    "  if (!parts[number - 1]) continue",
    "  console.log(`\\n===== slide ${number} =====\\n${parts[number - 1]}`)",
    "}",
  ].join('\n')
  await fs.mkdir(path.join(root, 'tools'), { recursive: true })
  await fs.writeFile(path.join(root, 'tools', 'context.mjs'), `${script}\n`, 'utf8')
}

export async function writeManifest(root, manifest) {
  await fs.mkdir(path.join(root, 'context'), { recursive: true })
  await fs.writeFile(path.join(root, 'context', 'harness-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')
}

export const userMessage = (text, extras = {}) => ({
  id: `user-${Math.random().toString(36).slice(2)}`,
  role: 'user',
  content: [{ type: 'text', text }],
  source: { kind: 'user' },
  ...extras,
})
