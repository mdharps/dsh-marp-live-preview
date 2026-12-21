import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import { watch as watchPromises } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allowsRawHtml, isMarpMarkdown, slideRanges } from '../shared/slides.js'
import { hasAuthorScript } from './incremental-engine.js'
import { assemblePreviewDocument, renderForPreview } from './marp-renderer.js'

export const API_PREFIX = '/api/marp-preview'
export const EXAMPLE_TOUR_RELATIVE_PATH = 'plugin-tour/plugin-tour.md'
const MAX_MARKDOWN_BYTES = 4 * 1024 * 1024
const MAX_ASSET_BYTES = 64 * 1024 * 1024
const SCAN_FILE_LIMIT = 4000
const SCAN_TREE_LIMIT = 6000
const FRONTMATTER_READ_BYTES = 8192
const PREVIEW_SNAPSHOT_LIMIT = 6
const IGNORED_DIRECTORIES = new Set([
  '.git', '.hg', '.svn', '.kilo', '.dsh', 'node_modules', 'dist', 'build', 'coverage',
  '.next', '.nuxt', '.turbo', '.pnpm-store', '.yarn',
])

const require = createRequire(import.meta.url)
let katexFontsDirectory

export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(status, code, message, details = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

/** @param {string} content */
function hashContent(content) {
  return createHash('sha256').update(content).digest('hex')
}

/** @param {string} filePath */
function newDeckMarkdown(filePath) {
  const stem = path.basename(filePath, path.extname(filePath))
  const words = stem.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'New deck'
  const title = words[0].toUpperCase() + words.slice(1)
  return [
    '---',
    'marp: true',
    'theme: default',
    'paginate: true',
    'size: 16:9',
    'math: katex',
    `header: ${JSON.stringify(title)}`,
    '---',
    '',
    `# ${title}`,
    '',
    'Start building this deck here — edit the Markdown or ask the coding agent for help.',
    '',
    '---',
    '',
    '## Slide 2',
    '',
    'Add the next idea here.',
    '',
  ].join('\n')
}

/**
 * Deck homes may provide their own starter templates. Use the full-lesson
 * template when it has content; fall back to the one-off starter, then to the
 * inline starter when the folder has no compatible template.
 * @param {{path:string}} workspace
 */
async function projectStarterMarkdown(workspace) {
  for (const relativePath of ['context/templates/starter-lesson.md', 'context/templates/starter-minimal.md']) {
    let template
    try {
      template = await fs.readFile(path.join(workspace.path, ...relativePath.split('/')), 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') continue
      throw error
    }
    if (template.trim() === '' || !isMarpMarkdown(template) || !template.includes('<style>')) continue
    return template.replace(/\r\n?/g, '\n')
  }
  return null
}

/** @param {string} value */
function posixRelative(value) {
  return value.split(path.sep).join('/')
}

/** @param {string} root @param {string} candidate */
function isInside(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

/** @param {string} workspaceId @param {string} relativePath */
function baseHrefFor(workspaceId, relativePath) {
  const directory = path.posix.dirname(relativePath)
  const encodedDirectory = directory === '.'
    ? ''
    : directory.split('/').filter(Boolean).map((part) => `${encodeURIComponent(part)}/`).join('')
  return `${API_PREFIX}/assets/${encodeURIComponent(workspaceId)}/${encodedDirectory}`
}

/** @param {string} fileName */
function assetContentType(fileName) {
  switch (path.extname(fileName).toLowerCase()) {
    case '.svg': return 'image/svg+xml; charset=utf-8'
    case '.png': return 'image/png'
    case '.jpg':
    case '.jpeg': return 'image/jpeg'
    case '.gif': return 'image/gif'
    case '.webp': return 'image/webp'
    case '.avif': return 'image/avif'
    case '.ico': return 'image/x-icon'
    case '.woff2': return 'font/woff2'
    case '.woff': return 'font/woff'
    case '.ttf': return 'font/ttf'
    case '.otf': return 'font/otf'
    case '.css': return 'text/css; charset=utf-8'
    case '.mp4': return 'video/mp4'
    case '.webm': return 'video/webm'
    case '.mp3': return 'audio/mpeg'
    case '.wav': return 'audio/wav'
    case '.json': return 'application/json; charset=utf-8'
    case '.pdf': return 'application/pdf'
    case '.html':
    case '.htm': return 'text/html; charset=utf-8'
    default: return 'application/octet-stream'
  }
}

/**
 * @param {{
 *   getWorkspaces: () => Array<{id:string,title?:string,path:string}> | Promise<Array<{id:string,title?:string,path:string}>>,
 *   getHomeWorkspaceId?: () => string | null | undefined | Promise<string | null | undefined>,
 * }} options
 */
export function createDeckService({ getWorkspaces, getHomeWorkspaceId = () => undefined }) {
  /**
   * Recent render snapshots for incremental previews. A snapshot is only ever
   * used when the caller names its renderId, and only for the same canonical
   * deck path, base URL, and HTML policy. Unknown, stale, cross-deck or
   * cross-mode ids fall back to a complete document. Snapshots are
   * deliberately independent of the current file revision: an older tab may
   * still be displaying an older render and is allowed to patch from it.
   *
   * @type {Map<string, {renderId:string, path:string, baseHref:string, mode:'safe'|'raw', patchSafe:boolean, slides:string[], tokenDigests:string[], css:string, slideCount:number}>}
   */
  const previewSnapshots = new Map()

  function newRenderId() {
    // Practically collision-free; never replace a snapshot that is still live.
    let renderId
    do renderId = `pr_${randomBytes(12).toString('hex')}`
    while (previewSnapshots.has(renderId))
    return renderId
  }

  /** @param {string | undefined} renderId */
  function previewSnapshot(renderId) {
    if (typeof renderId !== 'string' || renderId === '') return null
    const snapshot = previewSnapshots.get(renderId)
    if (snapshot === undefined) return null
    // Refresh recency so a snapshot being used as a base is not the next
    // eviction victim while its new successor is added.
    previewSnapshots.delete(renderId)
    previewSnapshots.set(renderId, snapshot)
    return snapshot
  }

  /** @param {{renderId:string}} snapshot */
  function rememberPreview(snapshot) {
    previewSnapshots.delete(snapshot.renderId)
    previewSnapshots.set(snapshot.renderId, snapshot)
    while (previewSnapshots.size > PREVIEW_SNAPSHOT_LIMIT) {
      previewSnapshots.delete(previewSnapshots.keys().next().value)
    }
  }

  /**
   * Serialize writes to the same canonical file. Revision checks only protect
   * against changes visible before a save begins; without this queue two
   * simultaneous saves could both read the same revision and then both rename
   * over each other (or collide on Windows), losing an accepted write.
   */
  /** @type {Map<string, Promise<unknown>>} */
  const writeQueues = new Map()
  /** @param {string} key @param {() => Promise<any>} task */
  function enqueueWrite(key, task) {
    const previous = writeQueues.get(key) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(task)
    const tail = next.catch(() => {})
    writeQueues.set(key, tail)
    return next.finally(() => {
      if (writeQueues.get(key) === tail) writeQueues.delete(key)
    })
  }

  /**
   * Resolve every registered workspace afresh. Workspaces may be added or
   * removed while the Host is running, so this is intentionally tiny and not
   * cached beyond a single request. Nothing is selected or read as a deck home
   * implicitly; a fresh profile starts with no home until the user chooses one.
   */
  async function availableWorkspaces() {
    const supplied = await getWorkspaces()
    const seen = new Set()
    const result = []
    for (const raw of supplied ?? []) {
      if (raw === null || typeof raw !== 'object' || typeof raw.path !== 'string') continue
      let real
      try {
        real = await fs.realpath(raw.path)
        const stat = await fs.stat(real)
        if (!stat.isDirectory()) continue
      } catch {
        continue
      }
      const key = process.platform === 'win32' ? real.toLowerCase() : real
      if (seen.has(key)) continue
      seen.add(key)
      result.push({
        id: typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : key,
        title: typeof raw.title === 'string' && raw.title.length > 0 ? raw.title : path.basename(real),
        path: real,
      })
    }
    return result
  }

  /**
   * The chosen home folder scopes every deck operation. `undefined` is used
   * only by direct service callers/tests that explicitly want the complete
   * registered set; the HTTP handler always starts with `null` (blank).
   */
  async function workspaces() {
    const all = await availableWorkspaces()
    const selected = await getHomeWorkspaceId?.()
    if (selected === undefined) return all
    if (selected === null || selected === '') return []
    const id = String(selected)
    return all.filter((workspace) => workspace.id === id)
  }

  /** @param {string} requestedPath */
  async function resolveDeck(requestedPath) {
    if (typeof requestedPath !== 'string' || requestedPath.trim() === '') {
      throw new ApiError(400, 'missing_path', 'A deck path is required.')
    }
    if (requestedPath.includes('\0')) {
      throw new ApiError(400, 'invalid_path', 'The deck path is not valid.')
    }
    let real
    try {
      real = await fs.realpath(path.resolve(requestedPath))
    } catch (error) {
      if (error?.code === 'ENOENT') throw new ApiError(404, 'not_found', 'That deck no longer exists.')
      throw error
    }
    let stat
    try {
      stat = await fs.stat(real)
    } catch (error) {
      if (error?.code === 'ENOENT') throw new ApiError(404, 'not_found', 'That deck no longer exists.')
      throw error
    }
    if (!stat.isFile()) throw new ApiError(404, 'not_found', 'That path is not a file.')
    const extension = path.extname(real).toLowerCase()
    if (extension !== '.md' && extension !== '.markdown') {
      throw new ApiError(415, 'not_markdown', 'Marp decks must be Markdown files.')
    }

    for (const workspace of await workspaces()) {
      if (!isInside(workspace.path, real)) continue
      const relativePath = posixRelative(path.relative(workspace.path, real))
      return {
        path: real,
        stat,
        workspace,
        workspaceId: workspace.id,
        workspaceTitle: workspace.title,
        relativePath,
        name: path.basename(real),
        baseHref: baseHrefFor(workspace.id, relativePath),
      }
    }
    throw new ApiError(403, 'outside_workspace', 'That deck is outside the workspaces this plugin can preview.')
  }

  /** @param {string} file @param {string} relativePath @param {{id:string,title:string,path:string}} workspace */
  async function describeDeck(file, relativePath, workspace) {
    const stat = await fs.stat(file)
    return {
      path: file,
      workspaceId: workspace.id,
      workspaceTitle: workspace.title,
      relativePath,
      name: path.basename(file),
      mtimeMs: stat.mtimeMs,
    }
  }

  async function listDecks() {
    const found = []
    let truncated = false

    for (const workspace of await workspaces()) {
      /** @type {string[]} */
      const pending = [workspace.path]
      while (pending.length > 0) {
        const directory = pending.pop()
        let entries
        try {
          entries = await fs.readdir(directory, { withFileTypes: true })
        } catch {
          continue
        }
        entries.sort((left, right) => left.name.localeCompare(right.name))
        for (const entry of entries) {
          if (entry.name.startsWith('.')) continue
          const fullPath = path.join(directory, entry.name)
          if (entry.isDirectory()) {
            if (!IGNORED_DIRECTORIES.has(entry.name)) pending.push(fullPath)
            continue
          }
          if (!entry.isFile() || !/\.(?:md|markdown)$/i.test(entry.name)) continue
          if (found.length >= SCAN_FILE_LIMIT) {
            truncated = true
            break
          }
          let handle
          try {
            handle = await fs.open(fullPath, 'r')
            const buffer = Buffer.alloc(FRONTMATTER_READ_BYTES)
            const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
            if (!isMarpMarkdown(buffer.subarray(0, bytesRead).toString('utf8'))) continue
            found.push({
              ...(await describeDeck(fullPath, posixRelative(path.relative(workspace.path, fullPath)), workspace)),
            })
          } catch {
            // A file disappearing mid-scan (or an unreadable Markdown file) must not fail the whole library.
          } finally {
            await handle?.close().catch(() => {})
          }
        }
        if (truncated) break
      }
      if (truncated) break
    }

    found.sort((left, right) => left.relativePath.localeCompare(right.relativePath))
    return { decks: found, truncated }
  }

  /**
   * Full recursive listing of the chosen deck home.
   * This powers the Files drawer: it includes non-deck files too. Hidden and
   * tool/build folders are skipped, as they are for deck discovery.
   */
  async function listFiles() {
    const [workspace] = await workspaces()
    if (!workspace) return { workspace: null, entries: [], truncated: false }
    const entries = []
    let truncated = false
    const pending = [{ directory: workspace.path, relativePath: '' }]
    while (pending.length > 0 && !truncated) {
      const current = pending.pop()
      let items
      try {
        items = await fs.readdir(current.directory, { withFileTypes: true })
      } catch {
        continue
      }
      items.sort((left, right) => left.name.localeCompare(right.name))
      for (const item of items) {
        if (item.name.startsWith('.')) continue
        const folder = item.isDirectory()
        if (folder && IGNORED_DIRECTORIES.has(item.name)) continue
        if (!folder && !item.isFile()) continue
        if (entries.length >= SCAN_TREE_LIMIT) {
          truncated = true
          break
        }
        const relativePath = current.relativePath ? `${current.relativePath}/${item.name}` : item.name
        const fullPath = path.join(current.directory, item.name)
        const pdf = !folder && /\.pdf$/i.test(item.name)
        let size = 0
        let mtimeMs = 0
        if (pdf) {
          try {
            const fileStat = await fs.stat(fullPath)
            size = fileStat.size
            mtimeMs = fileStat.mtimeMs
          } catch {
            // It may have been replaced mid-scan; it will appear on the next poll.
          }
        }
        entries.push({
          kind: folder ? 'folder' : 'file',
          name: item.name,
          relativePath,
          path: fullPath,
          markdown: !folder && /\.(?:md|markdown)$/i.test(item.name),
          pdf,
          ...(pdf ? { size, mtimeMs } : {}),
        })
        if (folder) pending.push({ directory: fullPath, relativePath })
      }
    }
    entries.sort((left, right) => left.relativePath.localeCompare(right.relativePath, undefined, { numeric: true }))
    return {
      workspace: { id: workspace.id, title: workspace.title, path: workspace.path },
      entries,
      truncated,
    }
  }

  /** @param {string} requestedPath */
  async function readDeck(requestedPath) {
    const description = await resolveDeck(requestedPath)
    if (description.stat.size > MAX_MARKDOWN_BYTES) {
      throw new ApiError(413, 'deck_too_large', 'This deck is too large to preview safely.')
    }
    const rawBytes = await fs.readFile(description.path)
    const raw = rawBytes.toString('utf8')
    // The browser textarea works in LF, so normalise for display only. Keep
    // the hash of the exact on-disk bytes as the optimistic-concurrency token,
    // and remember the file's line ending for a lossless round trip.
    const eol = raw.includes('\r\n') ? '\r\n' : '\n'
    const content = raw.replace(/\r\n?/g, '\n')
    return {
      path: description.path,
      workspaceId: description.workspaceId,
      workspaceTitle: description.workspaceTitle,
      relativePath: description.relativePath,
      name: description.name,
      baseHref: description.baseHref,
      content,
      eol,
      revision: hashContent(rawBytes),
      mtimeMs: (await fs.stat(description.path)).mtimeMs,
      slideCount: slideRanges(content).length,
    }
  }

  /**
   * Read a generated worksheet PDF scoped to a registered workspace. The
   * worksheet preview never accepts arbitrary files or exposes their bytes
   * as text; only genuine `.pdf` files inside the active deck home
   * are returned, for inline display in the coding window's PDF frame.
   * @param {string} requestedPath
   */
  async function readPdf(requestedPath) {
    if (typeof requestedPath !== 'string' || requestedPath.trim() === '' || requestedPath.includes('\0')) {
      throw new ApiError(400, 'invalid_path', 'A worksheet PDF path is required.')
    }
    let real
    try {
      real = await fs.realpath(path.resolve(requestedPath))
    } catch (error) {
      if (error?.code === 'ENOENT') throw new ApiError(404, 'pdf_not_found', 'That worksheet PDF no longer exists.')
      throw error
    }
    const stat = await fs.stat(real).catch(() => null)
    if (stat === null || !stat.isFile()) throw new ApiError(404, 'pdf_not_found', 'That worksheet PDF no longer exists.')
    if (path.extname(real).toLowerCase() !== '.pdf') {
      throw new ApiError(415, 'not_pdf', 'Only PDF worksheet previews can be shown in this pane.')
    }
    if (stat.size > MAX_ASSET_BYTES) throw new ApiError(413, 'pdf_too_large', 'This worksheet PDF is too large to preview safely.')
    for (const workspace of await workspaces()) {
      if (!isInside(workspace.path, real)) continue
      return {
        buffer: await fs.readFile(real),
        contentType: 'application/pdf',
        name: path.basename(real),
        relativePath: posixRelative(path.relative(workspace.path, real)),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      }
    }
    throw new ApiError(403, 'outside_workspace', 'That worksheet PDF is outside the selected home folder.')
  }

  /** @param {{path:string}} input */
  async function createDeck({ path: requestedRelativePath }) {
    const [workspace] = await workspaces()
    if (!workspace) throw new ApiError(404, 'workspace_not_found', 'Choose a home folder before creating a new deck.')
    if (typeof requestedRelativePath !== 'string' || requestedRelativePath.trim() === '') {
      throw new ApiError(400, 'invalid_path', 'Enter a relative .md path inside your home folder.')
    }
    const slashed = requestedRelativePath.trim().replaceAll('\\', '/')
    const parts = slashed.split('/').filter(Boolean)
    if (
      requestedRelativePath.includes('\0') || slashed.endsWith('/') || path.posix.isAbsolute(slashed) ||
      path.win32.isAbsolute(slashed) || parts.length === 0 ||
      parts.some((part) => part === '.' || part === '..' || part.startsWith('.') || part.includes(':') || /[<>:"|?*\u0000-\u001f]/.test(part))
    ) {
      throw new ApiError(400, 'invalid_path', 'Enter a relative .md path inside your home folder.')
    }
    let relativePath = parts.join('/')
    if (!/\.(?:md|markdown)$/i.test(relativePath)) relativePath += '.md'
    const target = path.resolve(workspace.path, ...relativePath.split('/'))
    if (!isInside(workspace.path, target)) {
      throw new ApiError(400, 'invalid_path', 'Enter a relative .md path inside your home folder.')
    }
    const starter = (await projectStarterMarkdown(workspace)) ?? newDeckMarkdown(target)
    try {
      await fs.mkdir(path.dirname(target), { recursive: true })
    } catch (error) {
      if (error?.code === 'EEXIST' || error?.code === 'ENOTDIR') {
        throw new ApiError(409, 'already_exists', 'Something already exists at that path.')
      }
      throw error
    }
    try {
      await fs.writeFile(target, starter, { encoding: 'utf8', flag: 'wx' })
    } catch (error) {
      if (error?.code === 'EEXIST') throw new ApiError(409, 'already_exists', 'Something already exists at that path.')
      throw error
    }
    return { deck: await readDeck(target) }
  }

  /**
   * The containing folder of a deck that passed the same workspace-boundary
   * checks as every preview/save. Used as the cwd of a new terminal window.
   * @param {string} requestedPath
   */
  async function terminalDirectory(requestedPath) {
    const description = await resolveDeck(requestedPath)
    return path.dirname(description.path)
  }

  /** @param {string} requestedPath */
  async function revisionOf(requestedPath) {
    const description = await resolveDeck(requestedPath)
    const bytes = await fs.readFile(description.path)
    return {
      revision: hashContent(bytes),
      mtimeMs: (await fs.stat(description.path)).mtimeMs,
    }
  }

  /**
   * @param {{path:string,content:string,expectedRevision:string}} input
   */
  async function saveDeck({ path: requestedPath, content, expectedRevision }) {
    if (typeof content !== 'string') {
      throw new ApiError(400, 'invalid_content', 'Deck content must be text.')
    }
    if (Buffer.byteLength(content, 'utf8') > MAX_MARKDOWN_BYTES) {
      throw new ApiError(413, 'deck_too_large', 'This deck is too large to save safely.')
    }
    if (typeof expectedRevision !== 'string') {
      throw new ApiError(400, 'missing_revision', 'Reload the deck before saving.')
    }
    const description = await resolveDeck(requestedPath)
    const queueKey = process.platform === 'win32' ? description.path.toLowerCase() : description.path

    return enqueueWrite(queueKey, async () => {
      const beforeBytes = await fs.readFile(description.path)
      const rawBefore = beforeBytes.toString('utf8')
      const before = rawBefore.replace(/\r\n?/g, '\n')
      const currentRevision = hashContent(beforeBytes)
      if (currentRevision !== expectedRevision) {
        const stat = await fs.stat(description.path)
        throw new ApiError(409, 'conflict', 'The file changed on disk since it was opened.', {
          revision: currentRevision,
          mtimeMs: stat.mtimeMs,
        })
      }

      // The editor always returns LF. Preserve the file's existing convention
      // (CRLF or LF), so only the bytes actually changed differ after an edit.
      // A no-op must also be byte-identical. Besides avoiding a redundant write,
      // that retires a stale watcher event without creating a new revision.
      const normalized = content.replace(/\r\n?/g, '\n')
      const eol = rawBefore.includes('\r\n') ? '\r\n' : '\n'
      const toWrite = eol === '\r\n' ? normalized.replace(/\n/g, '\r\n') : normalized
      if (normalized === before && toWrite === rawBefore) {
        const stat = await fs.stat(description.path)
        return {
          revision: currentRevision,
          mtimeMs: stat.mtimeMs,
          savedAt: new Date().toISOString(),
          unchanged: true,
        }
      }
      const directory = path.dirname(description.path)
      const temporary = path.join(
        directory,
        `.${path.basename(description.path)}.${process.pid}.${randomBytes(5).toString('hex')}.marp-preview.tmp`,
      )
      await fs.writeFile(temporary, toWrite, 'utf8')
      try {
        await fs.rename(temporary, description.path)
      } catch (error) {
        await fs.rm(temporary, { force: true }).catch(() => {})
        throw error
      }

      const stat = await fs.stat(description.path)
      return {
        revision: hashContent(Buffer.from(toWrite, 'utf8')),
        mtimeMs: stat.mtimeMs,
        savedAt: new Date().toISOString(),
      }
    })
  }

  /**
   * Render a deck for preview. A request that names a matching `baseRenderId`
   * gets a small patch (changed slide SVGs and, only when different, scoped
   * deck CSS). Everything else deliberately gets a complete document so the
   * existing staged-iframe path remains the safe fallback.
   *
   * @param {{path:string, content?:string, baseRenderId?:string}} input
   */
  async function renderDeck({ path: requestedPath, content, baseRenderId }) {
    const description = await resolveDeck(requestedPath)
    const source = typeof content === 'string' ? content : await fs.readFile(description.path, 'utf8')
    if (Buffer.byteLength(source, 'utf8') > MAX_MARKDOWN_BYTES) {
      throw new ApiError(413, 'deck_too_large', 'This deck is too large to render safely.')
    }
    try {
      const mode = allowsRawHtml(source) ? 'raw' : 'safe'
      const requestedBase = previewSnapshot(baseRenderId)
      const base = requestedBase !== null &&
        requestedBase.path === description.path &&
        requestedBase.baseHref === description.baseHref &&
        requestedBase.mode === mode
        ? requestedBase
        : null

      // Script tags inserted with innerHTML/template adoption do not execute.
      // Raw HTML decks that contain one always take a fresh iframe load. The
      // check is intentionally conservative (a `<script>` in a code block also
      // disables patching), and once unsafe, the following render is full too
      // so side effects of removed scripts are also cleared.
      const patchSafe = mode === 'safe' || !hasAuthorScript(source)

      const rendered = renderForPreview({ content: source, previous: base })
      const renderId = newRenderId()
      /** @type {{renderId:string, path:string, baseHref:string, mode:'safe'|'raw', patchSafe:boolean, slides:string[], tokenDigests:string[], css:string, slideCount:number}} */
      const snapshot = {
        renderId,
        path: description.path,
        baseHref: description.baseHref,
        mode,
        patchSafe,
        slides: rendered.slides,
        tokenDigests: rendered.tokenDigests,
        css: rendered.scopedCss,
        slideCount: rendered.slides.length,
      }

      // Adding/removing a slide changes the shell list. Keep that structural
      // change on the full staged-iframe path; patches only replace existing
      // slide SVGs by index.
      const canPatch = base !== null &&
        base.patchSafe &&
        patchSafe &&
        base.slides.length === rendered.slides.length

      if (!canPatch) {
        const document = assemblePreviewDocument({
          slides: rendered.slides,
          scopedCss: rendered.scopedCss,
          baseHref: description.baseHref,
        })
        rememberPreview(snapshot)
        return {
          html: document.html,
          slideCount: document.slideCount,
          renderId,
          incremental: false,
        }
      }

      /** @type {{index:number, svg:string}[]} */
      const changedSlides = []
      for (let index = 0; index < rendered.slides.length; index += 1) {
        if (base.slides[index] !== rendered.slides[index]) {
          changedSlides.push({ index, svg: rendered.slides[index] })
        }
      }
      const cssChanged = base.css !== rendered.scopedCss
      /** @type {{renderId:string, baseRenderId:string, incremental:true, slideCount:number, changedSlides:{index:number, svg:string}[], cssChanged:boolean, css?:string}} */
      const patch = {
        renderId,
        baseRenderId: base.renderId,
        incremental: true,
        slideCount: rendered.slides.length,
        changedSlides,
        cssChanged,
      }
      if (cssChanged) patch.css = rendered.scopedCss
      rememberPreview(snapshot)
      return patch
    } catch (error) {
      throw new ApiError(422, 'render_failed', error instanceof Error ? error.message : 'Marp could not render this deck.')
    }
  }

  /**
   * @param {string} workspaceId
   * @param {string} encodedRelativePath
   */
  async function readAsset(workspaceId, encodedRelativePath) {
    let relativePath
    try {
      relativePath = encodedRelativePath
        .split('/')
        .map((part) => decodeURIComponent(part))
        .join(path.sep)
    } catch {
      throw new ApiError(400, 'invalid_asset_path', 'The asset path is not valid.')
    }
    if (relativePath.includes('\0')) throw new ApiError(400, 'invalid_asset_path', 'The asset path is not valid.')
    const workspace = (await workspaces()).find((candidate) => candidate.id === workspaceId)
    if (workspace === undefined) throw new ApiError(404, 'workspace_not_found', 'That workspace is no longer open.')

    const candidate = path.resolve(workspace.path, relativePath)
    if (!isInside(workspace.path, candidate)) {
      throw new ApiError(403, 'outside_workspace', 'That asset is outside the workspace.')
    }
    let real
    try {
      real = await fs.realpath(candidate)
    } catch {
      throw new ApiError(404, 'asset_not_found', 'That asset could not be found.')
    }
    if (!isInside(workspace.path, real)) {
      throw new ApiError(403, 'outside_workspace', 'That asset is outside the workspace.')
    }
    const stat = await fs.stat(real).catch(() => null)
    if (stat === null || !stat.isFile()) throw new ApiError(404, 'asset_not_found', 'That asset could not be found.')
    if (stat.size > MAX_ASSET_BYTES) throw new ApiError(413, 'asset_too_large', 'That asset is too large to preview.')
    return {
      buffer: await fs.readFile(real),
      contentType: assetContentType(real),
      fileName: path.basename(real),
      mtimeMs: stat.mtimeMs,
    }
  }

  /** @param {string} fileName */
  async function readKatexFont(fileName) {
    if (!/^[A-Za-z0-9_.-]+\.(?:woff2?|ttf)$/.test(fileName)) {
      throw new ApiError(404, 'font_not_found', 'That font could not be found.')
    }
    if (katexFontsDirectory === undefined) {
      const packageJson = require.resolve('katex/package.json')
      katexFontsDirectory = path.join(path.dirname(packageJson), 'dist', 'fonts')
    }
    const file = path.join(katexFontsDirectory, fileName)
    try {
      return {
        buffer: await fs.readFile(file),
        contentType: assetContentType(fileName),
      }
    } catch {
      throw new ApiError(404, 'font_not_found', 'That font could not be found.')
    }
  }

  /**
   * Summarize only open/most-recent synthetic or authorized decks without
   * rendering them. This lets the client present a multi-deck tray without a
   * request per recent path. Full source, diffs and conflicts stay isolated to
   * the selected deck, or to its own local recovery draft.
   *
   * @param {string[]} requestedPaths
   */
  async function recentDecks(requestedPaths) {
    if (!Array.isArray(requestedPaths)) return []
    const summaries = []
    for (const requested of requestedPaths.slice(0, 12)) {
      try {
        const deck = await readDeck(requested)
        summaries.push({
          path: deck.path,
          name: deck.name,
          workspaceTitle: deck.workspaceTitle,
          relativePath: deck.relativePath,
          workspaceId: deck.workspaceId,
          slideCount: deck.slideCount,
          mtimeMs: deck.mtimeMs,
        })
      } catch (error) {
        if (!(error instanceof ApiError) || (error.code !== 'not_found' && error.code !== 'outside_workspace')) throw error
      }
    }
    return summaries
  }

  /**
   * Host-managed event watcher for one open deck. The browser subscribes
   * once and receives the current revision immediately; any mutation is sent
   * as a new revision. A short coalescing delay also handles editors that
   * write several chunks (or rename a temporary file) before publishing.
   *
   * @param {string} requestedPath
   * @param {{signal?: AbortSignal, onUpdate:(event: {revision:string, mtimeMs:number})=>void, onError?:(error:unknown)=>void}} options
   */
  async function watchDeck(requestedPath, { signal, onUpdate, onError }) {
    let current = requestedPath
    let closed = false
    let watcher
    let debounce
    let lastSent = null
    let checking = false
    let pendingCheck = false
    let generation = 0
    const registrations = new Set()
    const safetyTimer = setInterval(() => { if (!closed) scheduleCheck() }, 1600)
    safetyTimer.unref?.()

    const close = () => {
      if (closed) return
      closed = true
      generation += 1
      clearTimeout(debounce)
      clearInterval(safetyTimer)
      for (const registration of registrations) registration.abort()
      registrations.clear()
      try { watcher?.close() } catch { /* already unwatched */ }
      signal?.removeEventListener('abort', close)
    }

    const check = async () => {
      if (closed) return
      if (checking) {
        pendingCheck = true
        return
      }
      checking = true
      try {
        const result = await revisionOf(current)
        if (closed || lastSent === result.revision) return
        lastSent = result.revision
        onUpdate(result)
      } catch (error) {
        if (closed) return
        onError?.(error)
      } finally {
        checking = false
        if (pendingCheck && !closed) {
          pendingCheck = false
          void check()
        }
      }
    }

    const scheduleCheck = () => {
      if (closed) return
      clearTimeout(debounce)
      debounce = setTimeout(() => { void check() }, 140)
    }

    const install = async () => {
      const mine = ++generation
      const registration = new AbortController()
      registrations.add(registration)
      let description
      try {
        description = await resolveDeck(current)
      } catch (error) {
        if (!closed) onError?.(error)
        return
      }
      if (closed || mine !== generation) return
      try {
        // fs.promises.watch waits for the OS watch registration to be live.
        // The async iterator is aborted by its per-generation registration.
        const iterator = watchPromises(description.path, {
          encoding: 'utf8',
          persistent: false,
          signal: registration.signal,
        })
        watcher = { close: () => { registration.abort() } }
        void (async () => {
          try {
            for await (const _change of iterator) {
              if (closed || mine !== generation) return
              scheduleCheck()
            }
          } catch (error) {
            if (closed || mine !== generation) return
            onError?.(error)
            if (mine === generation) void install()
          }
        })()
      } catch (error) {
        if (!closed) onError?.(error)
      }
    }

    signal?.addEventListener('abort', close, { once: true })
    await check()
    if (!closed) await install()
    return close
  }

  /**
   * Add the optional guided tour to the selected home folder. This only runs
   * after an explicit POST from the user; opening the plugin or choosing a
   * home never creates a file. Reusing an existing tour is safe and idempotent.
   */
  async function createExampleDeck() {
    const [workspace] = await workspaces()
    if (!workspace) throw new ApiError(404, 'workspace_not_found', 'Choose a home folder before adding the example deck.')
    const target = path.resolve(workspace.path, ...EXAMPLE_TOUR_RELATIVE_PATH.split('/'))
    if (!isInside(workspace.path, target)) {
      throw new ApiError(400, 'invalid_path', 'The example deck path is outside your home folder.')
    }
    let created = false
    try {
      await fs.access(target)
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
      let source
      try {
        source = await fs.readFile(fileURLToPath(new URL('../examples/plugin-tour.md', import.meta.url)), 'utf8')
      } catch {
        throw new ApiError(500, 'example_unavailable', 'The example deck is missing from this plugin install.')
      }
      await fs.mkdir(path.dirname(target), { recursive: true })
      try {
        await fs.writeFile(target, source, { encoding: 'utf8', flag: 'wx' })
        created = true
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error
      }
    }
    return { created, deck: await readDeck(target) }
  }

  return {
    workspaces,
    availableWorkspaces,
    listDecks,
    listFiles,
    readDeck,
    readPdf,
    createDeck,
    createExampleDeck,
    terminalDirectory,
    revisionOf,
    saveDeck,
    renderDeck,
    readAsset,
    readKatexFont,
    watchDeck,
    recentDecks,
  }
}
