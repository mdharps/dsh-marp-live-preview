import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { access, readFile, realpath, stat as statFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiError } from './deck-service.js'

const PLUGIN_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const GITHUB_API = 'https://api.github.com'
const USER_AGENT = 'dsh-marp-live-preview'
const ACCOUNT_CACHE_MS = 10_000
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000
const MAX_REPORTED_CHANGES = 80

// The panel writes short-lived files beside a deck while saving or exporting.
// They are not part of the lesson repository even when the workspace's
// .gitignore does not mention them.
const TEMP_PATHSPEC_EXCLUDES = [
  ':(exclude,glob)**/.marp-export-*',
  ':(exclude,glob)**/*.marp-preview.tmp',
]
const GENERATED_EXPORT_PATTERN = /^(.*?)(?: \(\d+\))?\.(?:html?|pdf|pptx)$/i
const GIT_OVERRIDE_ENV_KEYS = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_COMMON_DIR',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_PREFIX',
]

/** @param {string | undefined} value */
function cleanOutput(value) {
  return String(value ?? '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
}

/**
 * Turn git/GitHub stderr into a short user-facing message. Never include the
 * credential itself: GCM reads it from the OS store and only the Host uses it.
 * @param {string} value
 */
export function sanitizeGitMessage(value) {
  return cleanOutput(value)
    .replace(/((?:git\+)?https?:\/\/)[^/\s@]+@/gi, '$1[redacted]@')
    .replace(/gh[opsu]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+/g, '[redacted]')
    .slice(-1400)
}

/**
 * Remove credentials embedded in a remote URL before it leaves the Host.
 * HTTP(S) userinfo is always removed; for other URL schemes only a password
 * is removed so a normal `ssh://git@…` URL stays meaningful. Local paths and
 * scp-style `git@host:owner/repo` remotes are returned unchanged.
 * @param {unknown} value
 */
export function stripRemoteUrlCredentials(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  if (/^(?:git\+)?https?:\/\//i.test(raw)) {
    return raw.replace(/^((?:git\+)?https?:\/\/)[^/@\s]+@/i, '$1')
  }
  try {
    const url = new URL(raw)
    if (url.password) {
      url.password = ''
      return url.toString()
    }
  } catch { /* local path or scp-style remote */ }
  return raw
}

/**
 * Recognize the HTTPS and SSH GitHub remote forms. Other hosts (including a
 * local bare repository used by tests) return null.
 * @param {unknown} url
 */
export function parseGithubRepoUrl(url) {
  const value = String(url ?? '').trim().replace(/^git\+/, '')
  if (!value) return null
  const match = value.match(/^(?:https?:\/\/(?:[^@/\s]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i)
  if (!match) return null
  const owner = match[1]
  const repo = match[2].replace(/\.git$/i, '')
  if (!owner || !repo) return null
  const slug = `${owner}/${repo}`
  return { owner, repo, slug, htmlUrl: `https://github.com/${slug}` }
}

/** @param {unknown} value */
export function validateRepoName(value) {
  const name = String(value ?? '').trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name) || name.endsWith('.')) {
    throw new ApiError(400, 'invalid_repository_name', 'Use 1–100 letters, numbers, dots, hyphens or underscores; the name must start with a letter or number.')
  }
  return name
}

/**
 * Parse `git status --porcelain=v1 -b`. The first line describes the branch and
 * upstream; remaining lines are two status columns, a space and a path.
 * @param {string} output
 */
export function parsePorcelainStatus(output) {
  const lines = cleanOutput(output).split('\n').filter((line) => line.length > 0)
  const state = { branch: 'HEAD', upstream: null, ahead: 0, behind: 0, detached: false, unborn: false, changes: [] }
  if (lines[0]?.startsWith('## ')) {
    const header = lines.shift().slice(3).trim()
    if (header.startsWith('No commits yet on ')) {
      state.branch = header.slice('No commits yet on '.length).trim()
      state.unborn = true
    } else if (header.startsWith('Initial commit on ')) {
      state.branch = header.slice('Initial commit on '.length).trim()
      state.unborn = true
    } else {
      const [left, right] = header.split('...')
      const branch = left.trim()
      if (branch === 'HEAD (no branch)' || branch === 'HEAD') state.detached = true
      else state.branch = branch
      if (right) {
        const upstream = right.match(/^(\S+?)(?:\s+\[(.+)\])?$/)
        state.upstream = upstream?.[1] ?? null
        const extra = upstream?.[2] ?? ''
        state.ahead = Number(/(?:^|, )ahead (\d+)/.exec(extra)?.[1] ?? 0)
        state.behind = Number(/(?:^|, )behind (\d+)/.exec(extra)?.[1] ?? 0)
      }
    }
  }
  state.changes = lines.map((line) => {
    const raw = line.slice(0, 2)
    let file = line.slice(3).trim()
    if (file.includes(' -> ')) file = file.split(' -> ').pop()
    file = file.replace(/^"|"$/g, '')
    const untracked = raw === '??'
    return {
      status: raw.trim() || '?',
      path: file,
      untracked,
      staged: !untracked && raw[0] !== ' ' && raw[0] !== '?' && raw[0] !== '!',
    }
  })
  return state
}

function normalizePath(value) {
  const resolved = path.resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

/** @param {string} relativePath */
function isTemporaryArtifact(relativePath) {
  return /(^|\/)\.marp-export-/i.test(relativePath) || /\.marp-preview\.tmp$/i.test(relativePath)
}

/** @param {unknown} value */
function normalizeWorkspaceId(value) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 200) {
    throw new ApiError(400, 'invalid_workspace', 'The workspace identifier is not valid.')
  }
  return value
}

/** @param {string} displayName */
function suggestedRepoNameFor(displayName) {
  const cleaned = String(displayName ?? '').trim().replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 100)
  try { return validateRepoName(cleaned) }
  catch { return 'lesson-workspace' }
}

function killProcessTree(child) {
  if (!child?.pid) return
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    } else {
      child.kill('SIGKILL')
    }
  } catch { /* best effort */ }
}

/**
 * Spawn a process with an argument array (never a shell) and bounded output.
 * @param {string} command
 * @param {string[]} args
 * @param {{cwd?:string, env?:NodeJS.ProcessEnv, input?:string, timeoutMs?:number}} [options]
 */
export function runProcess(command, args, { cwd, env = {}, input, timeoutMs = 120_000 } = {}) {
  return new Promise((resolve) => {
    let child
    let stdout = ''
    let stderr = ''
    let settled = false
    let timer
    const MAX = 262_144
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    // An explicitly undefined override removes an inherited variable. This is
    // how repo-targeted Git commands avoid GIT_DIR/GIT_WORK_TREE redirection.
    const childEnv = { ...process.env, ...env }
    for (const [key, value] of Object.entries(childEnv)) {
      if (value === undefined) delete childEnv[key]
    }
    try {
      child = spawn(command, args, {
        cwd,
        env: childEnv,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ code: -1, stdout: '', stderr: '', error: error instanceof Error ? error.message : String(error) })
      return
    }
    child.stdout?.on('data', (chunk) => { stdout = (stdout + chunk).slice(-MAX) })
    child.stderr?.on('data', (chunk) => { stderr = (stderr + chunk).slice(-MAX) })
    child.stdin?.on('error', () => { /* process closed its input */ })
    child.once('error', (error) => finish({ code: -1, stdout, stderr, error: error instanceof Error ? error.message : String(error) }))
    child.once('close', (code, signal) => finish({ code: typeof code === 'number' ? code : -1, signal, stdout, stderr }))
    if (input !== undefined) child.stdin?.end(input)
    else child.stdin?.end()
    timer = setTimeout(() => {
      killProcessTree(child)
      finish({ code: -1, stdout, stderr: `${stderr}\nTimed out after ${Math.round(timeoutMs / 1000)} seconds.`.trim(), error: 'timeout' })
    }, timeoutMs)
    timer.unref?.()
  })
}

function parseCredentialOutput(output) {
  const fields = {}
  for (const line of cleanOutput(output).split('\n')) {
    const separator = line.indexOf('=')
    if (separator > 0) fields[line.slice(0, separator)] = line.slice(separator + 1)
  }
  return fields
}

function makeErrorFromGit(result, code, message, details = {}) {
  const detail = sanitizeGitMessage([result?.stderr, result?.stdout, result?.error].filter(Boolean).join('\n'))
  return new ApiError(502, code, message, { detail: detail || 'Git returned no additional details.', ...details })
}

function fallbackTargetMetadata(packageInfo, root) {
  const displayName = String(packageInfo.name ?? path.basename(root)).replace(/^@[^/]+\//, '') || 'dsh-marp-live-preview'
  return {
    id: '',
    title: displayName,
    path: root,
    displayName,
    suggestedRepoName: suggestedRepoNameFor(displayName) || 'dsh-marp-live-preview',
    suggestedDescription: String(packageInfo.description ?? 'Marp Live Preview for DeepSeek Harness')
      .replace(/\s+/g, ' ').trim().slice(0, 350),
    version: String(packageInfo.version ?? ''),
  }
}

function emptyRepoStatus() {
  return {
    available: true,
    state: 'no_workspace',
    initialized: false,
    gitVersion: '',
    workspaceId: '',
    workspaceTitle: '',
    path: '',
    displayName: '',
    suggestedRepoName: '',
    suggestedDescription: '',
    version: '',
    branch: 'HEAD',
    upstream: null,
    ahead: 0,
    behind: 0,
    detached: false,
    unborn: false,
    changes: [],
    changedCount: 0,
    changesTruncated: false,
    clean: true,
    untrackedCount: 0,
    stagedCount: 0,
    hasRemote: false,
    remotes: [],
    remoteName: '',
    remoteTracked: false,
    upstreamRemote: '',
    upstreamBranch: '',
    remoteUrl: '',
    remoteSlug: '',
    remoteUrlKind: '',
    htmlUrl: '',
    canPull: false,
    canPush: false,
    pullBlockedReason: 'no_workspace',
    pushBlockedReason: 'no_workspace',
    operationInProgress: '',
    error: '',
  }
}

function baseRepoStatus(target) {
  return {
    ...emptyRepoStatus(),
    state: 'ready',
    workspaceId: target.id,
    workspaceTitle: target.title,
    path: target.path,
    displayName: target.displayName,
    suggestedRepoName: target.suggestedRepoName,
    suggestedDescription: target.suggestedDescription,
    version: target.version,
    pullBlockedReason: '',
    pushBlockedReason: '',
  }
}

/**
 * Create the GitHub login and Git sync service.
 *
 * The service must be given exactly one repository target:
 * - `resolveWorkspace(workspaceId)` maps an opaque server-side workspace id to
 *   the registered lesson workspace; every Git command then runs against that
 *   workspace root only. This is the mode used by the browser UI.
 * - `root` is an explicit fixed repository folder for the plugin's own source
 *   development and for tests. There is intentionally no implicit plugin-root
 *   default, so a workspace operation can never silently fall back to it.
 *
 * Tokens come from Git Credential Manager's OS-backed store and are never
 * stored by this service or returned to the browser.
 *
 * @param {{
 *   root?: string,
 *   resolveWorkspace?: (workspaceId?: string) => Promise<{id:string,title?:string,path:string}|null> | {id:string,title?:string,path:string}|null,
 *   env?: NodeJS.ProcessEnv,
 *   runProcess?: typeof runProcess,
 *   fetchImpl?: typeof fetch,
 *   spawnImpl?: typeof spawn,
 *   credentialProvider?: () => Promise<{username?:string,token?:string}|null>,
 *   now?: () => number,
 * }} [options]
 */
export function createGitService({
  root,
  resolveWorkspace,
  env = process.env,
  runProcess: run = runProcess,
  fetchImpl = globalThis.fetch,
  spawnImpl = spawn,
  credentialProvider,
  now = Date.now,
} = {}) {
  const hasRoot = typeof root === 'string' && root.trim().length > 0
  const hasResolver = typeof resolveWorkspace === 'function'
  if (hasRoot === hasResolver) {
    throw new Error('createGitService requires exactly one explicit repository target: a root folder or a resolveWorkspace function. It no longer defaults to the plugin folder.')
  }
  const fixedMode = hasRoot
  const fixedRoot = hasRoot ? path.resolve(root) : ''
  const loginCwd = hasRoot ? fixedRoot : PLUGIN_ROOT
  const packageInfo = fixedMode
    ? (() => { try { return JSON.parse(readFileSync(path.join(fixedRoot, 'package.json'), 'utf8')) } catch { return {} } })()
    : {}
  const fixedTarget = fixedMode ? fallbackTargetMetadata(packageInfo, fixedRoot) : null
  const displayName = fixedTarget?.displayName ?? 'lesson-workspace'
  const version = fixedTarget?.version ?? ''
  let gcmSupport
  let gitVersionPromise
  let loginChild = null
  let loginTimer = null
  let loginState = { active: false, phase: 'idle', startedAt: null, finishedAt: null, error: '' }
  let accountCache = { at: 0, value: null }
  let mutex = Promise.resolve()

  const environment = {
    ...env,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: '0',
    GCM_GUI_PROMPT: '0',
  }
  for (const key of GIT_OVERRIDE_ENV_KEYS) environment[key] = undefined

  async function gcm(args, options = {}) {
    return run('git', ['credential-manager', ...args], {
      cwd: loginCwd,
      env: environment,
      timeoutMs: 20_000,
      ...options,
    })
  }

  /** @param {{path:string}} target */
  function gitFor(target) {
    return (args, options = {}) => run('git', args, { cwd: target.path, env: environment, timeoutMs: 120_000, ...options })
  }

  async function hasGcm() {
    if (credentialProvider) return true
    if (gcmSupport !== undefined) return gcmSupport
    const result = await gcm(['--version'], { timeoutMs: 10_000 })
    gcmSupport = result.code === 0
    return gcmSupport
  }

  /** Git's version is fixed for the lifetime of this service; cache the spawn. */
  async function getGitVersion() {
    if (gitVersionPromise === undefined) {
      gitVersionPromise = run('git', ['--version'], { cwd: loginCwd, env: environment, timeoutMs: 10_000 })
        .then((result) => ({ ok: result.code === 0, version: result.code === 0 ? cleanOutput(result.stdout) : '' }))
    }
    return gitVersionPromise
  }

  async function readStoredCredential() {
    try {
      if (credentialProvider) {
        const supplied = await credentialProvider()
        return supplied?.token ? { username: String(supplied.username ?? ''), token: String(supplied.token) } : null
      }
      const result = await gcm(['get'], {
        input: 'protocol=https\nhost=github.com\n\n',
        timeoutMs: 20_000,
      })
      if (result.code !== 0) return null
      const fields = parseCredentialOutput(result.stdout)
      return fields.password ? { username: fields.username ?? '', token: fields.password } : null
    } catch {
      return null
    }
  }

  async function githubApi(route, { method = 'GET', token, body } = {}) {
    let response
    try {
      response = await fetchImpl(`${GITHUB_API}${route}`, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': USER_AGENT,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: typeof globalThis.AbortSignal?.timeout === 'function' ? globalThis.AbortSignal.timeout(20_000) : undefined,
      })
    } catch (error) {
      throw new ApiError(503, 'github_unreachable', 'GitHub could not be reached. Check the internet connection and try again.', {
        reason: sanitizeGitMessage(error?.message || String(error)),
      })
    }
    let data = null
    try { data = await response.json() } catch { /* some errors have no JSON body */ }
    return { status: Number(response.status), data }
  }

  function githubFailure(response, fallback) {
    const status = response.status
    const apiMessage = typeof response.data?.message === 'string' ? response.data.message : ''
    if (status === 401) return new ApiError(401, 'github_login_expired', 'GitHub sign-in expired or was revoked. Sign in again, then retry.')
    if (status === 403 && /rate limit/i.test(apiMessage)) return new ApiError(429, 'github_rate_limited', 'GitHub’s API rate limit was reached. Try again later.')
    if (status === 403) return new ApiError(403, 'github_forbidden', apiMessage || 'GitHub refused this action for the signed-in account.')
    if (status === 422) return new ApiError(422, 'github_validation_failed', apiMessage || 'GitHub rejected the repository settings.')
    return new ApiError(502, 'github_api_error', apiMessage ? `GitHub: ${apiMessage}` : `${fallback} (HTTP ${status}).`, { githubStatus: status })
  }

  async function githubUser(token) {
    const response = await githubApi('/user', { token })
    if (response.status !== 200 || typeof response.data?.login !== 'string') throw githubFailure(response, 'The GitHub account could not be read')
    const user = response.data
    return {
      login: user.login,
      name: typeof user.name === 'string' ? user.name : '',
      email: typeof user.email === 'string' ? user.email : '',
      id: user.id,
      avatarUrl: typeof user.avatar_url === 'string' ? user.avatar_url : '',
      htmlUrl: typeof user.html_url === 'string' ? user.html_url : `https://github.com/${user.login}`,
    }
  }

  async function getAccount({ force = false } = {}) {
    const current = now()
    if (!force && accountCache.value && current - accountCache.at < ACCOUNT_CACHE_MS) return { ...accountCache.value }
    let value
    if (!(await hasGcm())) {
      value = { supported: false, connected: false, error: 'Git Credential Manager is not available. Install Git for Windows or Git Credential Manager to sign in.' }
    } else {
      const credential = await readStoredCredential()
      if (!credential?.token) {
        value = { supported: true, connected: false, error: '' }
      } else {
        try {
          value = { supported: true, connected: true, ...(await githubUser(credential.token)), error: '' }
        } catch (error) {
          value = { supported: true, connected: false, error: error instanceof ApiError ? error.message : 'Git sign-in could not be verified.' }
        }
      }
    }
    accountCache = { at: current, value }
    return { ...value }
  }

  /** @param {string} workspaceId */
  async function resolveTarget(workspaceId) {
    if (fixedMode) return fixedTarget
    const id = normalizeWorkspaceId(workspaceId)
    const workspace = await resolveWorkspace(id || undefined)
    if (!workspace) {
      if (id) throw new ApiError(404, 'workspace_not_found', 'That workspace is no longer open in DSH.')
      return null
    }
    if (typeof workspace.path !== 'string' || workspace.path.trim() === '') {
      throw new ApiError(404, 'workspace_not_found', 'The lesson workspace folder is no longer available.')
    }
    let real
    let info
    try {
      real = await realpath(path.resolve(workspace.path))
      info = await statFile(real)
    } catch {
      throw new ApiError(404, 'workspace_not_found', 'The lesson workspace folder is no longer available.')
    }
    if (!info.isDirectory()) throw new ApiError(404, 'workspace_not_found', 'The lesson workspace folder is no longer available.')
    const title = String(workspace.title ?? '').trim() || path.basename(real)
    return {
      id: String(workspace.id ?? id ?? ''),
      title,
      path: real,
      displayName: title,
      suggestedRepoName: suggestedRepoNameFor(title),
      suggestedDescription: `Marp lesson workspace: ${title}`,
      version: '',
    }
  }

  async function requireTarget(workspaceId) {
    const id = normalizeWorkspaceId(workspaceId)
    const target = await resolveTarget(id)
    if (target) return target
    throw new ApiError(409, 'workspace_not_found', 'No registered lesson workspace is available to sync.')
  }

  /** @param {{path:string}} target */
  async function isOwnRepo(target) {
    const result = await gitFor(target)(['rev-parse', '--show-toplevel'], { timeoutMs: 15_000 })
    if (result.code !== 0) return false
    let actual = cleanOutput(result.stdout)
    try { actual = await realpath(actual) } catch { /* use Git's reported path */ }
    return normalizePath(actual) === normalizePath(target.path)
  }

  /**
   * Read remote URLs and branch tracking in one Git invocation instead of
   * separate `git remote`, `git config` and `git remote get-url` calls.
   * @param {(args:string[], options?:object)=>Promise<any>} git
   */
  async function readConfigState(git) {
    const result = await git(['config', '--get-regexp', '^(remote\\..*\\.url|branch\\..*\\.(remote|merge))$'], { timeoutMs: 10_000 })
    const remoteUrls = new Map()
    const branchRemote = new Map()
    const branchMerge = new Map()
    if (result.code === 0) {
      for (const line of cleanOutput(result.stdout).split('\n')) {
        const separator = line.indexOf(' ')
        if (separator <= 0) continue
        const key = line.slice(0, separator)
        const value = line.slice(separator + 1).trim()
        if (!value) continue
        if (key.startsWith('remote.') && key.endsWith('.url')) {
          const name = key.slice('remote.'.length, -'.url'.length)
          if (name && !remoteUrls.has(name)) remoteUrls.set(name, value)
        } else if (key.startsWith('branch.') && key.endsWith('.remote')) {
          branchRemote.set(key.slice('branch.'.length, -'.remote'.length), value)
        } else if (key.startsWith('branch.') && key.endsWith('.merge')) {
          branchMerge.set(key.slice('branch.'.length, -'.merge'.length), value)
        }
      }
    }
    const remotes = [...remoteUrls.keys()]
    remotes.sort((left, right) => (left === 'origin' ? -1 : right === 'origin' ? 1 : 0))
    return { remotes, remoteUrls, branchRemote, branchMerge }
  }

  /**
   * Align push/pull with the branch's actual upstream rather than assuming
   * `origin` or `main` (the real lesson repository is `master`).
   * @param {(args:string[], options?:object)=>Promise<any>} git
   * @param {{branch:string, upstream:string|null, detached:boolean, unborn:boolean}} parsed
   * @param {{remotes:string[], remoteUrls:Map<string,string>, branchRemote:Map<string,string>, branchMerge:Map<string,string>}} configState
   */
  function readTracking(parsed, configState) {
    const { remotes, branchRemote, branchMerge } = configState
    if (parsed.detached) return { remoteName: remotes.includes('origin') ? 'origin' : (remotes.length === 1 ? remotes[0] : ''), remoteTracked: false, upstreamRemote: '', upstreamBranch: '' }
    let upstreamRemote = (parsed.branch && parsed.branch !== 'HEAD' ? branchRemote.get(parsed.branch) : '') ?? ''
    if (!upstreamRemote && parsed.upstream) {
      upstreamRemote = remotes.find((name) => parsed.upstream === name || parsed.upstream.startsWith(`${name}/`)) ?? ''
    }
    if (!remotes.includes(upstreamRemote)) upstreamRemote = ''
    let upstreamBranch = ''
    if (upstreamRemote && parsed.branch && parsed.branch !== 'HEAD') {
      upstreamBranch = String(branchMerge.get(parsed.branch) ?? '').replace(/^refs\/heads\//, '')
      if (!upstreamBranch && parsed.upstream?.startsWith(`${upstreamRemote}/`)) upstreamBranch = parsed.upstream.slice(upstreamRemote.length + 1)
    }
    const remoteTracked = Boolean(parsed.upstream && upstreamRemote && upstreamBranch && !parsed.unborn)
    const remoteName = remoteTracked
      ? upstreamRemote
      : (remotes.includes('origin') ? 'origin' : (remotes.length === 1 ? remotes[0] : ''))
    return { remoteName, remoteTracked, upstreamRemote, upstreamBranch }
  }

  /** @param {{path:string}} target */
  async function detectOperation(target) {
    // `isOwnRepo` has already established that this workspace root is the
    // repository root. Reading the marker files directly avoids another Git
    // process on every status poll. Worktrees/submodules use a `.git` file
    // containing `gitdir: …`, which is followed here as well.
    const dotGit = path.join(target.path, '.git')
    let gitDir = dotGit
    try {
      const info = await statFile(dotGit)
      if (info.isFile()) {
        const pointer = await readFile(dotGit, 'utf8')
        const match = /^gitdir:\s*(.+?)\s*$/m.exec(pointer)
        if (!match) return ''
        gitDir = path.resolve(target.path, match[1])
      } else if (!info.isDirectory()) {
        return ''
      }
    } catch {
      return ''
    }
    const markers = [
      ['MERGE_HEAD', 'merge'],
      ['CHERRY_PICK_HEAD', 'cherry-pick'],
      ['REVERT_HEAD', 'revert'],
      ['REBASE_HEAD', 'rebase'],
      ['rebase-merge', 'rebase'],
      ['rebase-apply', 'rebase'],
      ['BISECT_LOG', 'bisect'],
    ]
    for (const [marker, label] of markers) {
      try {
        await access(path.join(gitDir, marker))
        return label
      } catch { /* not present */ }
    }
    return ''
  }

  /**
   * Inspect the repository rooted exactly at the target workspace. Never
   * initialises anything and never walks to a parent repository.
   * @param {{id:string,title:string,path:string,displayName:string,suggestedRepoName:string,suggestedDescription:string,version:string}} target
   * @param {{fullChanges?:boolean}} [options]
   */
  async function inspectRepo(target, { fullChanges = false } = {}) {
    const git = gitFor(target)
    const base = baseRepoStatus(target)
    if (!(await isOwnRepo(target))) {
      return {
        ...base,
        state: 'not_repository',
        initialized: false,
        pullBlockedReason: 'not_repository',
        pushBlockedReason: 'not_repository',
      }
    }
    const statusResult = await git(['status', '--porcelain=v1', '-b', '--untracked-files=all'])
    if (statusResult.code !== 0) {
      return {
        ...base,
        state: 'error',
        initialized: false,
        error: sanitizeGitMessage(statusResult.stderr) || 'Git status failed.',
        pullBlockedReason: 'status_error',
        pushBlockedReason: 'status_error',
      }
    }
    const parsed = parsePorcelainStatus(statusResult.stdout)
    const allChanges = parsed.changes.filter((change) => !isTemporaryArtifact(change.path))
    const clean = allChanges.length === 0
    const configState = await readConfigState(git)
    const remotes = configState.remotes
    const tracking = readTracking(parsed, configState)
    const rawRemoteUrl = tracking.remoteName ? (configState.remoteUrls.get(tracking.remoteName) ?? '') : ''
    const github = parseGithubRepoUrl(rawRemoteUrl)
    const remoteUrl = stripRemoteUrlCredentials(rawRemoteUrl)
    const operationInProgress = await detectOperation(target)

    let pullBlockedReason = ''
    if (parsed.detached) pullBlockedReason = 'detached'
    else if (parsed.unborn) pullBlockedReason = 'unborn'
    else if (remotes.length === 0) pullBlockedReason = 'no_remote'
    else if (!tracking.remoteTracked) pullBlockedReason = 'no_upstream'
    else if (operationInProgress) pullBlockedReason = 'operation_in_progress'
    else if (!clean) pullBlockedReason = 'dirty'

    let pushBlockedReason = ''
    if (parsed.detached) pushBlockedReason = 'detached'
    else if (!tracking.remoteName) pushBlockedReason = 'no_remote'
    else if (operationInProgress) pushBlockedReason = 'operation_in_progress'

    return {
      ...base,
      state: 'ready',
      initialized: true,
      branch: parsed.branch,
      upstream: parsed.upstream,
      ahead: parsed.ahead,
      behind: parsed.behind,
      detached: parsed.detached,
      unborn: parsed.unborn,
      changes: fullChanges ? allChanges : allChanges.slice(0, MAX_REPORTED_CHANGES),
      changedCount: allChanges.length,
      changesTruncated: allChanges.length > MAX_REPORTED_CHANGES,
      clean,
      untrackedCount: allChanges.filter((change) => change.untracked).length,
      stagedCount: allChanges.filter((change) => change.staged).length,
      hasRemote: remotes.length > 0,
      remotes,
      remoteName: tracking.remoteName,
      remoteTracked: tracking.remoteTracked,
      upstreamRemote: tracking.upstreamRemote,
      upstreamBranch: tracking.upstreamBranch,
      remoteUrl,
      remoteSlug: github?.slug ?? '',
      remoteUrlKind: github ? 'github' : (remoteUrl ? 'other' : ''),
      htmlUrl: github?.htmlUrl ?? '',
      canPull: !pullBlockedReason,
      canPush: !pushBlockedReason,
      pullBlockedReason,
      pushBlockedReason,
      operationInProgress,
    }
  }

  async function getRepoStatus(workspaceId) {
    const target = await resolveTarget(workspaceId)
    const versionResult = await getGitVersion()
    const gitVersion = versionResult.version
    if (!target) {
      return {
        ...emptyRepoStatus(),
        available: versionResult.ok,
        gitVersion,
      }
    }
    const base = baseRepoStatus(target)
    if (!versionResult.ok) {
      return {
        ...base,
        available: false,
        state: 'git_missing',
        gitVersion: '',
        error: 'Git is not installed or is not on PATH.',
        pullBlockedReason: 'git_missing',
        pushBlockedReason: 'git_missing',
      }
    }
    return { ...(await inspectRepo(target)), available: true, gitVersion }
  }

  /** @param {{path:string}} target @param {{login:string,id?:number,email?:string}|null} account */
  async function ensureIdentity(target, account) {
    const git = gitFor(target)
    const identity = await readIdentity(git)
    if (!identity.name) {
      if (!account?.login) throw new ApiError(409, 'git_identity_required', 'Git has no user.name. Set a Git identity or sign in to GitHub, then retry.')
      const set = await git(['config', '--local', 'user.name', account.login])
      if (set.code !== 0) throw makeErrorFromGit(set, 'git_identity_failed', 'The Git user.name could not be configured.')
    }
    if (!identity.email) {
      if (!account?.login) throw new ApiError(409, 'git_identity_required', 'Git has no user.email. Set a Git identity or sign in to GitHub, then retry.')
      const fallbackEmail = `${account.id ?? 'github'}+${account.login}@users.noreply.github.com`
      const set = await git(['config', '--local', 'user.email', account.email || fallbackEmail])
      if (set.code !== 0) throw makeErrorFromGit(set, 'git_identity_failed', 'The Git user.email could not be configured.')
    }
  }

  /** @param {(args:string[], options?:object)=>Promise<any>} git */
  async function readIdentity(git) {
    const result = await git(['config', '--get-regexp', '^user\\.(name|email)$'], { timeoutMs: 10_000 })
    const identity = { name: '', email: '' }
    if (result.code === 0) {
      for (const line of cleanOutput(result.stdout).split('\n')) {
        const separator = line.indexOf(' ')
        if (separator <= 0) continue
        const key = line.slice(0, separator)
        const value = line.slice(separator + 1).trim()
        if (key === 'user.name') identity.name = value
        else if (key === 'user.email') identity.email = value
      }
    }
    return identity
  }

  /**
   * Workspace mode must not rewrite the lesson repository's local config. A
   * missing identity is supplied for this commit only, via `git -c`.
   * @param {{path:string}} target @param {{login:string,id?:number,email?:string}|null} account
   */
  async function perCommandIdentityArgs(target, account) {
    const git = gitFor(target)
    const identity = await readIdentity(git)
    const args = []
    if (!identity.name) {
      if (!account?.login) throw new ApiError(409, 'git_identity_required', 'Git has no user.name. Set a Git identity or sign in to GitHub, then retry.')
      args.push('-c', `user.name=${account.login}`)
    }
    if (!identity.email) {
      if (!account?.login) throw new ApiError(409, 'git_identity_required', 'Git has no user.email. Set a Git identity or sign in to GitHub, then retry.')
      const fallbackEmail = `${account.id ?? 'github'}+${account.login}@users.noreply.github.com`
      args.push('-c', `user.email=${account.email || fallbackEmail}`)
    }
    return args
  }

  /** @param {{path:string}} target @param {{login:string,id?:number,email?:string}|null} account */
  async function configureRepository(target, account) {
    const git = gitFor(target)
    if (!(await isOwnRepo(target))) {
      const init = await git(['init', '-b', 'main'])
      if (init.code !== 0) throw makeErrorFromGit(init, 'git_init_failed', 'The plugin folder could not be initialised as a Git repository.')
    }
    // Fixed-root plugin provisioning only. Workspace repositories are never
    // reconfigured here: their line endings, credential helper and identity
    // belong to the user/project.
    for (const args of [
      ['config', '--local', '--replace-all', 'credential.helper', 'manager'],
      ['config', '--local', 'core.autocrlf', 'false'],
    ]) {
      const result = await git(args)
      if (result.code !== 0) throw makeErrorFromGit(result, 'git_config_failed', 'The plugin repository could not be configured for GitHub sign-in.')
    }
    await ensureIdentity(target, account)
  }

  /** @param {{path:string}} target */
  async function hasCommits(target) {
    return (await gitFor(target)(['rev-parse', '--verify', 'HEAD'], { timeoutMs: 10_000 })).code === 0
  }

  function commitMessage(value, fallback) {
    const text = String(value ?? '').trim().replace(/\r\n/g, '\n').slice(0, 500)
    return text || fallback
  }

  function exclusive(task) {
    const result = mutex.then(task, task)
    mutex = result.then(() => undefined, () => undefined)
    return result
  }

  function loginSnapshot() {
    return { ...loginState }
  }

  function finishLogin(child, code, errorMessage = '') {
    if (loginChild !== child) return
    loginChild = null
    clearTimeout(loginTimer)
    loginTimer = null
    const finishedAt = new Date(now()).toISOString()
    if (code === 0) {
      loginState = { active: false, phase: 'done', startedAt: loginState.startedAt, finishedAt, error: '' }
      accountCache = { at: 0, value: null }
    } else {
      loginState = { active: false, phase: 'error', startedAt: loginState.startedAt, finishedAt, error: errorMessage || 'GitHub sign-in was not completed.' }
    }
  }

  async function startLogin() {
    if (loginChild) return { started: false, alreadyRunning: true, login: loginSnapshot() }
    if (!(await hasGcm())) {
      throw new ApiError(503, 'gcm_missing', 'Git Credential Manager is not installed. Install Git for Windows or Git Credential Manager to sign in to GitHub.')
    }
    const known = await getAccount({ force: true })
    const args = ['credential-manager', 'github', 'login', '--web', '--force']
    if (known.connected && known.login) args.push('--username', known.login)
    const startedAt = new Date(now()).toISOString()
    loginState = { active: true, phase: 'browser', startedAt, finishedAt: null, error: '' }
    let child
    try {
      child = spawnImpl('git', args, {
        cwd: loginCwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...env, GCM_INTERACTIVE: 'always', GIT_TERMINAL_PROMPT: '0' },
      })
    } catch (error) {
      finishLogin(null, -1, sanitizeGitMessage(error?.message || String(error)))
      return { started: false, login: loginSnapshot() }
    }
    loginChild = child
    let stderr = ''
    let stdout = ''
    child.stdout?.on('data', (chunk) => { stdout = (stdout + chunk).slice(-16_384) })
    child.stderr?.on('data', (chunk) => { stderr = (stderr + chunk).slice(-16_384) })
    child.once('error', (error) => finishLogin(child, -1, sanitizeGitMessage(error?.message || String(error))))
    child.once('close', (code) => finishLogin(child, code ?? -1, sanitizeGitMessage(stderr || stdout)))
    loginTimer = setTimeout(() => {
      if (loginChild === child) {
        killProcessTree(child)
        finishLogin(child, -1, 'GitHub sign-in timed out after 10 minutes.')
      }
    }, LOGIN_TIMEOUT_MS)
    loginTimer.unref?.()
    return { started: true, alreadyRunning: false, login: loginSnapshot() }
  }

  function cancelLogin() {
    if (!loginChild) return { cancelled: false, login: loginSnapshot() }
    const child = loginChild
    killProcessTree(child)
    finishLogin(child, -1, 'GitHub sign-in was cancelled. You can try again when ready.')
    return { cancelled: true, login: loginSnapshot() }
  }

  async function status({ workspaceId } = {}) {
    const [account, repo] = await Promise.all([getAccount(), getRepoStatus(workspaceId)])
    return { ok: true, account, repo, login: loginSnapshot() }
  }

  /**
   * Stage what is safe to commit and create a commit. Tracked changes are
   * always staged; untracked files only when explicitly confirmed. Plugin
   * temporary artifacts are excluded even if the workspace .gitignore omits
   * them. `git add -f` is never used.
   * @param {{path:string}} target
   * @param {string} message
   * @param {{allowEmpty?:boolean, includeUntracked?:boolean, identityArgs?:string[]}} [options]
   */
  async function commitChanges(target, message, { allowEmpty = false, includeUntracked = false, identityArgs = [] } = {}) {
    const git = gitFor(target)
    if (includeUntracked) {
      // `git add -A` stages modifications, deletions and new files together;
      // this also works in a newly initialised repository with no HEAD.
      const addAll = await git(['add', '-A', '--', '.', ...TEMP_PATHSPEC_EXCLUDES], { timeoutMs: 120_000 })
      if (addAll.code !== 0) throw makeErrorFromGit(addAll, 'git_add_failed', 'The files could not be staged for the commit.')
    } else if (await hasCommits(target)) {
      // Only tracked paths may be staged here; untracked files need explicit
      // confirmation. An unborn repository has no tracked paths to update.
      const addTracked = await git(['add', '-u', '--', '.'], { timeoutMs: 120_000 })
      if (addTracked.code !== 0) throw makeErrorFromGit(addTracked, 'git_add_failed', 'The files could not be staged for the commit.')
    }
    const diff = await git(['diff', '--cached', '--quiet'], { timeoutMs: 20_000 })
    if (diff.code === 0 && !allowEmpty) return { committed: false, hash: '' }
    if (diff.code !== 0 && diff.code !== 1) throw makeErrorFromGit(diff, 'git_status_failed', 'The staged changes could not be checked.')
    const commit = await git([...identityArgs, 'commit', ...(allowEmpty ? ['--allow-empty'] : []), '-m', message], { timeoutMs: 120_000 })
    if (commit.code !== 0) {
      if (/nothing to commit|no changes added/i.test(`${commit.stdout}\n${commit.stderr}`) && !allowEmpty) return { committed: false, hash: '' }
      throw makeErrorFromGit(commit, 'git_commit_failed', 'The changes could not be committed.')
    }
    const hash = await git(['rev-parse', '--short', 'HEAD'], { timeoutMs: 10_000 })
    return { committed: true, hash: cleanOutput(hash.stdout) || 'commit' }
  }

  /**
   * Generated PDF/HTML/PPTX exports are normally ignored by .gitignore. As a
   * second guard, refuse a new untracked file that is a sibling export of a
   * deck (e.g. `deck.pdf`, `deck (2).pptx`, `deck.html`, including a
   * `deck-interactive.md` → `deck-interactive.html` match). Existing tracked
   * interactive HTML and source images are unaffected because only new
   * untracked candidates are checked here.
   * @param {{path:string}} target
   * @param {string[]} candidates
   */
  async function findGeneratedExportViolations(target, candidates) {
    const candidateSet = new Set(candidates)
    const violations = []
    for (const relativePath of candidates) {
      if (isTemporaryArtifact(relativePath)) {
        violations.push(relativePath)
        continue
      }
      const match = GENERATED_EXPORT_PATTERN.exec(relativePath)
      if (!match) continue
      const stem = match[1]
      if (!stem || stem.endsWith('/')) continue
      let hasDeck = false
      for (const extension of ['.md', '.markdown']) {
        const deckPath = `${stem}${extension}`
        if (candidateSet.has(deckPath)) {
          hasDeck = true
          break
        }
        try {
          await access(path.join(target.path, ...deckPath.split('/')))
          hasDeck = true
          break
        } catch { /* no sibling deck */ }
      }
      if (hasDeck) violations.push(relativePath)
    }
    return violations
  }

  /**
   * @param {{path:string}} target
   * @param {{changes:Array<{path:string,untracked:boolean}>, untrackedCount:number}} repo
   * @param {boolean} includeUntracked
   */
  async function assertPushSafe(target, repo, includeUntracked) {
    const untracked = repo.changes.filter((change) => change.untracked && !isTemporaryArtifact(change.path))
    if (untracked.length === 0) return
    if (!includeUntracked) {
      throw new ApiError(409, 'untracked_files_need_confirmation',
        `${untracked.length} new untracked file${untracked.length === 1 ? '' : 's'} would be committed. Confirm them explicitly before pushing.`,
        { files: untracked.map((change) => change.path).slice(0, MAX_REPORTED_CHANGES), count: untracked.length })
    }
    const violations = await findGeneratedExportViolations(target, untracked.map((change) => change.path))
    if (violations.length > 0) {
      throw new ApiError(409, 'generated_export_staged',
        `Refusing to commit generated export file${violations.length === 1 ? '' : 's'}: ${violations.slice(0, 5).join(', ')}${violations.length > 5 ? ` (+${violations.length - 5} more)` : ''}. Remove them or add them to .gitignore; only source files should be committed here.`,
        { files: violations, count: violations.length })
    }
  }

  /**
   * Fixed-root plugin provisioning only. Workspace mode deliberately has no
   * publish/init wizard: lesson repositories must already exist and have a
   * remote added outside this dialog.
   */
  async function publish({ name, private: isPrivate = true, description = '', message = '' } = {}) {
    if (!fixedMode) {
      throw new ApiError(409, 'publish_not_supported', 'Publishing is only available for the plugin source repository. Add a GitHub remote to this lesson workspace outside this dialog.')
    }
    return exclusive(async () => {
      const target = fixedTarget
      const repoName = validateRepoName(name || target.suggestedRepoName)
      const repoDescription = String(description ?? '').replace(/\s+/g, ' ').trim().slice(0, 350)
      const credential = await readStoredCredential()
      if (!credential?.token) throw new ApiError(401, 'github_login_required', 'Sign in to GitHub before publishing this plugin.')
      let account
      try { account = await githubUser(credential.token) } catch (error) {
        if (error instanceof ApiError) throw error
        throw new ApiError(502, 'github_user_failed', 'The GitHub account could not be read.')
      }
      const repo = await getRepoStatus()
      if (repo.hasRemote || repo.remoteSlug || repo.remoteUrl) {
        throw new ApiError(409, 'repo_has_remote', 'This plugin already has a remote repository. Use Commit & push or Pull instead.')
      }
      const existing = await githubApi(`/repos/${encodeURIComponent(account.login)}/${encodeURIComponent(repoName)}`, { token: credential.token })
      if (existing.status === 200) {
        throw new ApiError(409, 'repo_name_taken', `GitHub already has a repository named ${account.login}/${repoName}. Choose another name, or open that repository separately.`)
      }
      if (existing.status !== 404) throw githubFailure(existing, 'The repository name could not be checked')
      await configureRepository(target, account)
      const initialMessage = commitMessage(message, `Initial commit: ${target.displayName}${target.version ? ` v${target.version}` : ''}`)
      await commitChanges(target, initialMessage, { allowEmpty: !(await hasCommits(target)), includeUntracked: true })
      const creation = await githubApi('/user/repos', {
        method: 'POST',
        token: credential.token,
        body: {
          name: repoName,
          description: repoDescription,
          private: Boolean(isPrivate),
          auto_init: false,
          has_issues: true,
          has_projects: false,
          has_wiki: false,
        },
      })
      if (creation.status !== 201 || !creation.data?.html_url) {
        if (creation.status === 422 && /already exists/i.test(String(creation.data?.message ?? ''))) {
          throw new ApiError(409, 'repo_name_taken', `GitHub already has a repository named ${account.login}/${repoName}.`)
        }
        throw githubFailure(creation, 'GitHub could not create the repository')
      }
      const htmlUrl = String(creation.data.html_url)
      const cloneUrl = String(creation.data.clone_url || `${htmlUrl}.git`)
      const add = await gitFor(target)(['remote', 'add', 'origin', cloneUrl], { timeoutMs: 20_000 })
      if (add.code !== 0) throw makeErrorFromGit(add, 'git_remote_failed', `The GitHub repository ${htmlUrl} was created, but the local remote could not be added.`, { repositoryUrl: htmlUrl })
      const push = await gitFor(target)(['-c', 'credential.helper=manager', 'push', '-u', 'origin', 'HEAD'], { timeoutMs: 240_000 })
      if (push.code !== 0) {
        throw makeErrorFromGit(push, 'github_push_failed', `The GitHub repository ${htmlUrl} was created, but the first push failed. Check the sign-in and try Commit & push again.`, { repositoryUrl: htmlUrl })
      }
      accountCache = { at: 0, value: null }
      return {
        ok: true,
        repository: { name: repoName, owner: account.login, slug: `${account.login}/${repoName}`, htmlUrl, private: Boolean(isPrivate) },
        account: await getAccount({ force: true }),
        repo: await getRepoStatus(),
      }
    })
  }

  async function push({ message = '', workspaceId, includeUntracked = false } = {}) {
    return exclusive(async () => {
      const id = normalizeWorkspaceId(workspaceId)
      const target = await requireTarget(id)
      const git = gitFor(target)
      const repo = await inspectRepo(target, { fullChanges: true })
      if (repo.state === 'error') throw new ApiError(502, 'git_status_failed', repo.error || 'The repository status could not be read.')
      if (!repo.initialized) {
        throw new ApiError(409, 'git_not_initialized', fixedMode
          ? 'Publish this plugin to GitHub first.'
          : 'This lesson workspace is not a Git repository. Initialise or clone it outside this dialog, then reopen.')
      }
      if (repo.detached) throw new ApiError(409, 'git_detached', 'This repository is on a detached HEAD. Switch to a branch before pushing.')
      if (repo.operationInProgress) throw new ApiError(409, 'git_operation_in_progress', `Finish the ${repo.operationInProgress} in progress before pushing.`)
      if (!repo.remoteName) {
        throw new ApiError(409, 'git_no_remote', fixedMode
          ? 'Publish this plugin to GitHub before pushing.'
          : 'This lesson workspace has no usable Git remote to push to. Add one outside this dialog first.')
      }
      const include = includeUntracked === true
      await assertPushSafe(target, repo, include)
      const credential = await readStoredCredential()
      if (!credential?.token) throw new ApiError(401, 'github_login_required', 'Sign in to GitHub before pushing.')
      let account
      try { account = await githubUser(credential.token) } catch (error) {
        if (error instanceof ApiError) throw error
        throw new ApiError(502, 'github_user_failed', 'The GitHub account could not be read.')
      }
      let identityArgs = []
      if (fixedMode) await ensureIdentity(target, account)
      else identityArgs = await perCommandIdentityArgs(target, account)
      const fallback = fixedMode
        ? `Update ${target.displayName}${target.version ? ` v${target.version}` : ''}`
        : `Update ${target.displayName} lessons`
      // A clean snapshot has nothing to stage or commit; still push any local
      // commits that are ahead of the upstream. (A dirty tree uses the guarded
      // staging path below.)
      const commit = repo.clean
        ? { committed: false, hash: '' }
        : await commitChanges(target, commitMessage(message, fallback), {
          includeUntracked: include,
          identityArgs,
        })
      if (!commit.committed && !(await hasCommits(target))) throw new ApiError(409, 'git_nothing_to_commit', 'There are no files to commit yet.')
      const pushArgs = repo.remoteTracked && repo.upstreamBranch
        ? ['-c', 'credential.helper=manager', 'push', repo.remoteName, `HEAD:refs/heads/${repo.upstreamBranch}`]
        : ['-c', 'credential.helper=manager', 'push', '-u', repo.remoteName, 'HEAD']
      const result = await git(pushArgs, { timeoutMs: 240_000 })
      if (result.code !== 0) {
        throw makeErrorFromGit(result, 'github_push_failed', fixedMode
          ? 'GitHub push failed. Check the sign-in and that the remote repository is reachable.'
          : 'Git push failed. Check the sign-in, confirm the remote is reachable, and pull first if the remote has new commits.')
      }
      accountCache = { at: 0, value: null }
      return { ok: true, committed: commit.committed, commit: commit.hash, account: await getAccount({ force: true }), repo: await getRepoStatus(id) }
    })
  }

  async function pull({ workspaceId } = {}) {
    return exclusive(async () => {
      const id = normalizeWorkspaceId(workspaceId)
      const target = await requireTarget(id)
      const git = gitFor(target)
      const repo = await inspectRepo(target)
      if (repo.state === 'error') throw new ApiError(502, 'git_status_failed', repo.error || 'The repository status could not be read.')
      if (!repo.initialized) {
        throw new ApiError(409, 'git_not_initialized', fixedMode
          ? 'This plugin folder is not a Git repository yet.'
          : 'This lesson workspace is not a Git repository. Initialise or clone it outside this dialog, then reopen.')
      }
      if (repo.detached) throw new ApiError(409, 'git_detached', 'This repository is on a detached HEAD. Switch to a branch before pulling.')
      if (repo.unborn) throw new ApiError(409, 'git_unborn', 'Make an initial commit before pulling.')
      if (repo.remotes.length === 0) throw new ApiError(409, 'git_no_remote', 'This repository has no remote to pull from.')
      if (!repo.remoteTracked) throw new ApiError(409, 'git_no_upstream', 'This branch has no upstream yet. Push it first to set one.')
      if (repo.operationInProgress) throw new ApiError(409, 'git_operation_in_progress', `Finish the ${repo.operationInProgress} in progress before pulling.`)
      if (!repo.clean) throw new ApiError(409, 'working_tree_dirty', 'Commit or discard local changes before pulling so nothing can be overwritten.')
      const credential = await readStoredCredential()
      if (!credential?.token) throw new ApiError(401, 'github_login_required', 'Sign in to GitHub before pulling.')
      const result = await git(['-c', 'credential.helper=manager', 'pull', '--ff-only', '--no-rebase'], { timeoutMs: 240_000 })
      if (result.code !== 0) throw makeErrorFromGit(result, 'github_pull_failed', 'GitHub pull failed. The local branch may have diverged or the remote may be unavailable.')
      accountCache = { at: 0, value: null }
      return { ok: true, account: await getAccount({ force: true }), repo: await getRepoStatus(id) }
    })
  }

  function dispose() {
    clearTimeout(loginTimer)
    loginTimer = null
    if (loginChild) {
      const child = loginChild
      loginChild = null
      killProcessTree(child)
      loginState = { active: false, phase: 'idle', startedAt: null, finishedAt: null, error: '' }
    }
  }

  return { root: fixedRoot || null, status, startLogin, cancelLogin, publish, push, pull, dispose }
}

export const defaultPluginRoot = PLUGIN_ROOT
