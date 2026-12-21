import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  createGitService,
  defaultPluginRoot,
  parseGithubRepoUrl,
  parsePorcelainStatus,
  sanitizeGitMessage,
  stripRemoteUrlCredentials,
  validateRepoName,
} from '../lib/git-service.js'
import { createMarpPreviewHandler } from '../lib/api.js'

const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: '0', GCM_GUI_PROMPT: '0' }
const TEST_CREDENTIAL = async () => ({ username: 'tester', token: 'test-placeholder-token' })

const DECK = [
  '---',
  'marp: true',
  'theme: default',
  '---',
  '',
  '# Demo lesson',
  '',
  'First slide.',
  '',
].join('\n')

// Mirrors the important generated-output rules in SampleDecks's own .gitignore:
// PDF/PPTX/ordinary HTML/PNG exports are ignored, except tracked interactive
// HTML and explicitly unignored lesson assets. Interactive HTML is unignored
// here so a same-stem generated file can exercise the extra safety guard.
const WORKSPACE_GITIGNORE = [
  '*.pptx',
  '*.pdf',
  '*.png',
  '/renders/',
  '/exports/',
  '/sources/',
  '*.html',
  '!*-interactive.html',
  '__pycache__/',
  '*.pyc',
  '*.aux',
  'Thumbs.db',
  '.DS_Store',
  '',
].join('\n')

function gitTry(cwd, args, extraEnv = {}) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...gitEnv, ...extraEnv },
    windowsHide: true,
  })
}

function gitSync(cwd, args, extraEnv = {}) {
  const result = gitTry(cwd, args, extraEnv)
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr || result.stdout}`)
  return result.stdout.trim()
}

function commitAs(cwd, message, name = 'Workspace Owner', email = 'owner@example.invalid') {
  return gitSync(cwd, ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-m', message])
}

async function makeTemp(t, prefix) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  return directory
}

async function makePluginFolder(t) {
  const base = await makeTemp(t, 'dsh-marp-git-')
  const root = path.join(base, 'test-plugin')
  await fs.mkdir(root, { recursive: true })
  await fs.writeFile(path.join(root, 'package.json'), JSON.stringify({
    name: '@local/test-plugin', version: '1.2.3', description: 'A test plugin for Git sync.',
  }, null, 2) + '\n', 'utf8')
  await fs.writeFile(path.join(root, 'README.md'), '# Test plugin\n\nInitial content.\n', 'utf8')
  await fs.writeFile(path.join(root, '.gitignore'), 'node_modules/\n', 'utf8')
  return { base, root }
}

/**
 * Create a temporary SampleDecks-shaped lesson workspace, initialised on
 * `master` (like the real repository) with an optional local bare origin.
 * No repo-local Git identity is configured, so workspace-mode code must not
 * depend on one being written there.
 */
async function makeDeckWorkspace(t, { rootName = 'SampleDecks', branch = 'master', withRemote = true } = {}) {
  const base = await makeTemp(t, 'dsh-marp-git-workspace-')
  const root = path.join(base, rootName)
  await fs.mkdir(root, { recursive: true })
  await fs.writeFile(path.join(root, '.gitignore'), WORKSPACE_GITIGNORE, 'utf8')
  const deckDir = path.join(root, 'lessons', 'algebra', 'demo')
  await fs.mkdir(deckDir, { recursive: true })
  await fs.writeFile(path.join(deckDir, 'demo.md'), DECK, 'utf8')
  gitSync(root, ['init', '-b', branch])
  gitSync(root, ['add', '.gitignore', 'lessons/algebra/demo/demo.md'])
  commitAs(root, 'Initial lesson commit')
  let bare = ''
  if (withRemote) {
    bare = path.join(base, `${rootName}.git`).replaceAll('\\', '/')
    gitSync(base, ['init', '--bare', bare])
    gitSync(root, ['remote', 'add', 'origin', bare])
    gitSync(root, ['push', '-u', 'origin', branch])
  }
  return { base, root: await fs.realpath(root), bare, branch, deckDir }
}

/**
 * Build a resolver-mode service for temp workspaces, with a fake GitHub
 * account/API. The resolver only sees the scoped workspaces supplied here,
 * mirroring the DeckService's SampleDecks scoping.
 */
function workspaceService(workspaces, { cloneUrl = 'https://example.invalid/unused.git', ...options } = {}) {
  const byId = new Map(workspaces.map((workspace) => [workspace.id, workspace]))
  return createGitService({
    resolveWorkspace: async (workspaceId) => (workspaceId ? (byId.get(workspaceId) ?? null) : (workspaces[0] ?? null)),
    credentialProvider: TEST_CREDENTIAL,
    fetchImpl: fakeGithub('tester', cloneUrl).fetchImpl,
    ...options,
  })
}

function fakeGithub(login, cloneUrl, { existing = false } = {}) {
  const calls = []
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(url)
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ method: options.method ?? 'GET', path: parsed.pathname, body, authorization: options.headers?.Authorization })
    if (parsed.pathname === '/user') {
      return new globalThis.Response(JSON.stringify({ login, name: 'Test Account', email: '', id: 4242, avatar_url: '', html_url: `https://github.com/${login}` }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })
    }
    if (parsed.pathname.startsWith('/repos/') && (options.method ?? 'GET') === 'GET') {
      return new globalThis.Response(JSON.stringify({ message: existing ? 'exists' : 'Not Found' }), {
        status: existing ? 200 : 404, headers: { 'Content-Type': 'application/json' },
      })
    }
    if (parsed.pathname === '/user/repos' && options.method === 'POST') {
      return new globalThis.Response(JSON.stringify({
        html_url: `https://github.com/${login}/${body.name}`, clone_url: cloneUrl,
      }), { status: 201, headers: { 'Content-Type': 'application/json' } })
    }
    return new globalThis.Response(JSON.stringify({ message: 'unexpected route' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
  return { calls, fetchImpl }
}

test('GitHub URL, repository name, remote redaction and porcelain status helpers', () => {
  assert.deepEqual(parseGithubRepoUrl('https://github.com/sample-org/dsh-marp-live-preview.git'), {
    owner: 'sample-org', repo: 'dsh-marp-live-preview', slug: 'sample-org/dsh-marp-live-preview', htmlUrl: 'https://github.com/sample-org/dsh-marp-live-preview',
  })
  assert.equal(parseGithubRepoUrl('git@github.com:owner/repo.git').slug, 'owner/repo')
  assert.equal(parseGithubRepoUrl('https://token@github.com/owner/repo.git').slug, 'owner/repo')
  assert.equal(parseGithubRepoUrl('C:/tmp/remote.git'), null)
  assert.equal(validateRepoName('  dsh-marp-live-preview  '), 'dsh-marp-live-preview')
  for (const bad of ['', '.hidden', 'two words', 'a/b', 'x'.repeat(101)]) {
    assert.throws(() => validateRepoName(bad), (error) => error.code === 'invalid_repository_name')
  }

  assert.equal(stripRemoteUrlCredentials('https://example-secret@github.com/owner/repo.git'), 'https://github.com/owner/repo.git')
  assert.equal(stripRemoteUrlCredentials('https://user:password@github.com/owner/repo.git'), 'https://github.com/owner/repo.git')
  assert.equal(stripRemoteUrlCredentials('git@github.com:owner/repo.git'), 'git@github.com:owner/repo.git')
  assert.equal(stripRemoteUrlCredentials('C:/tmp/remote.git'), 'C:/tmp/remote.git')
  assert.ok(!sanitizeGitMessage('fatal: unable to access https://example-secret@github.com/owner/repo.git').includes('example-secret'))
  assert.ok(!sanitizeGitMessage('remote: https://test-placeholder-abcdef@github.com/owner/repo').includes('test-placeholder-abcdef'))

  const tracked = parsePorcelainStatus('## main...origin/main [ahead 2, behind 1]\n M src/a.js\n?? new.md\nA  added.txt\n')
  assert.equal(tracked.branch, 'main')
  assert.equal(tracked.upstream, 'origin/main')
  assert.equal(tracked.ahead, 2)
  assert.equal(tracked.behind, 1)
  assert.deepEqual(tracked.changes, [
    { status: 'M', path: 'src/a.js', untracked: false, staged: false },
    { status: '??', path: 'new.md', untracked: true, staged: false },
    { status: 'A', path: 'added.txt', untracked: false, staged: true },
  ])
  const initial = parsePorcelainStatus('## No commits yet on main\n?? README.md\n')
  assert.equal(initial.unborn, true)
  assert.equal(initial.branch, 'main')
  assert.equal(initial.changes.length, 1)
  assert.equal(initial.changes[0].untracked, true)
  const detached = parsePorcelainStatus('## HEAD (no branch)\n M a.txt\n')
  assert.equal(detached.detached, true)
  assert.equal(detached.changes[0].untracked, false)
})

test('explicit-root plugin mode keeps initialising, publishing, committing, pushing and pulling the plugin folder', async (t) => {
  const { base, root } = await makePluginFolder(t)
  const bare = path.join(base, 'remote.git').replaceAll('\\', '/')
  gitSync(base, ['init', '--bare', bare])
  const github = fakeGithub('tester', bare)
  const service = createGitService({
    root,
    credentialProvider: TEST_CREDENTIAL,
    fetchImpl: github.fetchImpl,
  })
  t.after(() => service.dispose())
  assert.equal(service.root, root)

  const before = await service.status()
  assert.equal(before.account.connected, true)
  assert.equal(before.account.login, 'tester')
  assert.equal(before.repo.initialized, false)
  assert.equal(before.repo.state, 'not_repository')
  assert.equal(before.repo.suggestedRepoName, 'test-plugin')
  assert.equal(await fs.stat(path.join(root, '.git')).then(() => true, () => false), false, 'status must not initialise anything')

  const published = await service.publish({ name: 'test-plugin', private: true, description: 'Published from a test' })
  assert.equal(published.ok, true)
  assert.deepEqual(published.repository, {
    name: 'test-plugin', owner: 'tester', slug: 'tester/test-plugin', htmlUrl: 'https://github.com/tester/test-plugin', private: true,
  })
  assert.equal(published.repo.initialized, true)
  assert.equal(published.repo.state, 'ready')
  assert.equal(published.repo.path, root)
  assert.equal(published.repo.remoteUrl, bare)
  assert.equal(published.repo.clean, true)
  assert.equal(published.repo.branch, 'main')
  assert.equal(published.repo.upstream, 'origin/main')
  assert.equal(published.repo.remoteName, 'origin')
  assert.equal(published.repo.remoteTracked, true)
  assert.equal(published.repo.hasRemote, true)
  assert.deepEqual(published.repo.remotes, ['origin'])
  assert.equal(published.repo.canPull, true)
  assert.equal(published.repo.canPush, true)
  assert.equal(gitSync(root, ['config', '--local', '--get', 'credential.helper']), 'manager')
  assert.equal(gitSync(root, ['config', '--local', '--get', 'core.autocrlf']), 'false')
  assert.equal(gitSync(root, ['log', '-1', '--pretty=%s']), 'Initial commit: test-plugin v1.2.3')
  const tracked = gitSync(root, ['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').sort()
  assert.deepEqual(tracked, ['.gitignore', 'README.md', 'package.json'])
  assert.match(gitSync(root, ['--git-dir', bare, 'log', '-1', '--pretty=%s', 'main']), /^Initial commit: test-plugin v1\.2\.3/)
  const post = github.calls.find((call) => call.method === 'POST' && call.path === '/user/repos')
  assert.deepEqual(post.body, {
    name: 'test-plugin', description: 'Published from a test', private: true,
    auto_init: false, has_issues: true, has_projects: false, has_wiki: false,
  })
  assert.equal(post.authorization, 'Bearer test-placeholder-token', 'the credential is sent to GitHub only, never through git args')
  assert.ok(!JSON.stringify(published).includes('test-placeholder-token'), 'the token never reaches an API response')

  await assert.rejects(() => service.publish({ name: 'another' }), (error) => error.code === 'repo_has_remote' && error.status === 409)

  await fs.writeFile(path.join(root, 'README.md'), '# Test plugin\n\nSecond content.\n', 'utf8')
  const pushed = await service.push({ message: 'Add second line' })
  assert.equal(pushed.committed, true)
  assert.match(pushed.commit, /^[0-9a-f]{7,}$/)
  assert.equal(gitSync(root, ['--git-dir', bare, 'log', '-1', '--pretty=%s', 'main']), 'Add second line')
  assert.equal(pushed.repo.clean, true)

  const other = path.join(base, 'other-clone')
  gitSync(base, ['clone', '-b', 'main', bare, other])
  gitSync(other, ['config', 'user.name', 'Test Peer'])
  gitSync(other, ['config', 'user.email', 'test-peer@example.invalid'])
  await fs.writeFile(path.join(other, 'REMOTE-ONLY.md'), '# From another machine\n', 'utf8')
  gitSync(other, ['add', '-A'])
  gitSync(other, ['commit', '-m', 'Remote update'])
  gitSync(other, ['push', 'origin', 'main'])
  const pulled = await service.pull()
  assert.equal(pulled.ok, true)
  assert.equal(await fs.readFile(path.join(root, 'REMOTE-ONLY.md'), 'utf8'), '# From another machine\n')
  assert.equal(pulled.repo.clean, true)
  assert.equal(gitSync(root, ['log', '-1', '--pretty=%s']), 'Remote update')

  await fs.writeFile(path.join(root, 'README.md'), '# Test plugin\n\nUncommitted local edit.\n', 'utf8')
  await assert.rejects(() => service.pull(), (error) => error.code === 'working_tree_dirty' && error.status === 409)
})

test('publish rejects missing sign-in, an existing repository name and an expired token without touching the remote', async (t) => {
  const { base, root } = await makePluginFolder(t)
  const bare = path.join(base, 'remote.git').replaceAll('\\', '/')
  gitSync(base, ['init', '--bare', bare])
  const signedOut = createGitService({
    root,
    credentialProvider: async () => null,
    fetchImpl: fakeGithub('tester', bare).fetchImpl,
  })
  await assert.rejects(() => signedOut.publish({ name: 'test-plugin' }), (error) => error.code === 'github_login_required' && error.status === 401)
  signedOut.dispose()

  const taken = createGitService({
    root,
    credentialProvider: async () => ({ token: 'test-placeholder-token' }),
    fetchImpl: fakeGithub('tester', bare, { existing: true }).fetchImpl,
  })
  await assert.rejects(() => taken.publish({ name: 'test-plugin' }), (error) => error.code === 'repo_name_taken' && error.status === 409)
  assert.equal(await fs.stat(path.join(root, '.git')).then(() => true, () => false), false, 'a name collision should be checked before any local repo write')
  taken.dispose()

  const expiredCalls = []
  const expired = createGitService({
    root,
    credentialProvider: async () => ({ token: 'test-placeholder-expired' }),
    fetchImpl: async (url) => {
      expiredCalls.push(new URL(url).pathname)
      return new globalThis.Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401, headers: { 'Content-Type': 'application/json' } })
    },
  })
  const status = await expired.status()
  assert.equal(status.account.connected, false)
  assert.match(status.account.error, /sign-in expired/i)
  await assert.rejects(() => expired.publish({ name: 'test-plugin' }), (error) => error.code === 'github_login_expired' && error.status === 401)
  assert.deepEqual(expiredCalls, ['/user', '/user'])
  expired.dispose()
})

test('a service requires an explicit root or workspace resolver and never defaults to the plugin folder', () => {
  assert.throws(() => createGitService(), /requires exactly one explicit repository target/)
  assert.throws(() => createGitService({ root: defaultPluginRoot, resolveWorkspace: async () => null }), /requires exactly one explicit repository target/)
  // A fresh clone may live in any directory name; compare with this checkout's
  // actual package root rather than assuming the repository folder name.
  const checkoutRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  assert.equal(defaultPluginRoot.toLowerCase(), checkoutRoot.toLowerCase())
})

test('workspace resolver targets the SampleDecks repository on master, aligns push/pull with upstream, and rejects unknown workspaces', async (t) => {
  const workspace = await makeDeckWorkspace(t)
  const service = workspaceService([{ id: 'marp', title: 'SampleDecks', path: workspace.root }], { cloneUrl: workspace.bare })
  t.after(() => service.dispose())
  assert.equal(service.root, null)

  const before = await service.status({ workspaceId: 'marp' })
  assert.equal(before.account.connected, true)
  assert.equal(before.repo.state, 'ready')
  assert.equal(before.repo.workspaceId, 'marp')
  assert.equal(before.repo.workspaceTitle, 'SampleDecks')
  assert.equal(before.repo.displayName, 'SampleDecks')
  assert.equal(before.repo.path, workspace.root)
  assert.notEqual(before.repo.path, defaultPluginRoot)
  assert.equal(before.repo.initialized, true)
  assert.equal(before.repo.branch, 'master')
  assert.equal(before.repo.upstream, 'origin/master')
  assert.equal(before.repo.remoteName, 'origin')
  assert.equal(before.repo.remoteTracked, true)
  assert.deepEqual(before.repo.remotes, ['origin'])
  assert.equal(before.repo.hasRemote, true)
  assert.equal(before.repo.clean, true)
  assert.equal(before.repo.untrackedCount, 0)
  assert.equal(before.repo.changedCount, 0)
  assert.equal(before.repo.canPull, true)
  assert.equal(before.repo.canPush, true)
  assert.equal(before.repo.pullBlockedReason, '')

  const deckPath = path.join(workspace.deckDir, 'demo.md')
  await fs.writeFile(deckPath, DECK.replace('First slide.', 'First slide edited.'), 'utf8')
  const dirty = await service.status({ workspaceId: 'marp' })
  assert.equal(dirty.repo.clean, false)
  assert.equal(dirty.repo.changedCount, 1)
  assert.equal(dirty.repo.untrackedCount, 0)
  assert.deepEqual(dirty.repo.changes, [{
    status: 'M', path: 'lessons/algebra/demo/demo.md', untracked: false, staged: false,
  }])
  assert.equal(dirty.repo.canPull, false)
  assert.equal(dirty.repo.pullBlockedReason, 'dirty')
  assert.equal(dirty.repo.canPush, true)

  const pushed = await service.push({ workspaceId: 'marp', message: 'Update lesson' })
  assert.equal(pushed.committed, true)
  assert.match(pushed.commit, /^[0-9a-f]{7,}$/)
  assert.equal(gitSync(workspace.root, ['log', '-1', '--pretty=%s']), 'Update lesson')
  assert.equal(gitSync(workspace.root, ['--git-dir', workspace.bare, 'log', '-1', '--pretty=%s', 'master']), 'Update lesson')
  assert.equal(pushed.repo.clean, true)
  assert.equal(pushed.repo.branch, 'master')
  assert.equal(pushed.repo.upstream, 'origin/master')

  // A clean tree with a local commit ahead is still pushable without creating
  // another commit, on master (not a hard-coded main/origin pair).
  await fs.writeFile(deckPath, DECK.replace('First slide.', 'First slide committed locally.'), 'utf8')
  gitSync(workspace.root, ['add', '--', 'lessons/algebra/demo/demo.md'])
  commitAs(workspace.root, 'Local lesson commit')
  const cleanPush = await service.push({ workspaceId: 'marp' })
  assert.equal(cleanPush.committed, false)
  assert.equal(cleanPush.commit, '')
  assert.equal(gitSync(workspace.root, ['--git-dir', workspace.bare, 'log', '-1', '--pretty=%s', 'master']), 'Local lesson commit')
  assert.equal(cleanPush.repo.clean, true)

  const other = path.join(workspace.base, 'other-clone')
  gitSync(workspace.base, ['clone', '-b', 'master', workspace.bare, other])
  await fs.writeFile(path.join(other, 'REMOTE-ONLY.md'), '# Remote lesson\n', 'utf8')
  gitSync(other, ['add', 'REMOTE-ONLY.md'])
  commitAs(other, 'Remote lesson update', 'Remote Teacher', 'remote@example.invalid')
  gitSync(other, ['push', 'origin', 'master'])
  const pulled = await service.pull({ workspaceId: 'marp' })
  assert.equal(pulled.ok, true)
  assert.equal((await fs.readFile(path.join(workspace.root, 'REMOTE-ONLY.md'), 'utf8')).replace(/\r\n/g, '\n'), '# Remote lesson\n')
  assert.equal(gitSync(workspace.root, ['log', '-1', '--pretty=%s']), 'Remote lesson update')
  assert.equal(pulled.repo.clean, true)
  assert.equal(pulled.repo.canPull, true)

  await fs.writeFile(deckPath, DECK.replace('First slide.', 'Uncommitted local edit.'), 'utf8')
  await assert.rejects(() => service.pull({ workspaceId: 'marp' }), (error) => error.code === 'working_tree_dirty' && error.status === 409)

  // An unregistered/decoy id is refused before any Git command; there is no
  // fallback to another workspace or to the plugin source folder.
  await assert.rejects(() => service.status({ workspaceId: 'decoy' }), (error) => error.code === 'workspace_not_found' && error.status === 404)
  await assert.rejects(() => service.push({ workspaceId: 'decoy' }), (error) => error.code === 'workspace_not_found' && error.status === 404)
  await assert.rejects(() => service.pull({ workspaceId: 'decoy' }), (error) => error.code === 'workspace_not_found' && error.status === 404)
})

test('workspace push requires untracked confirmation and never commits generated exports or plugin temporary files', async (t) => {
  const workspace = await makeDeckWorkspace(t)
  const service = workspaceService([{ id: 'marp', title: 'SampleDecks', path: workspace.root }], { cloneUrl: workspace.bare })
  t.after(() => service.dispose())

  const newLessonDir = path.join(workspace.root, 'lessons', 'geometry', 'new-lesson')
  await fs.mkdir(newLessonDir, { recursive: true })
  const newLesson = path.join(newLessonDir, 'new-lesson.md')
  await fs.writeFile(newLesson, DECK.replace('Demo lesson', 'New geometry lesson'), 'utf8')
  // These four are generated/ignored and must never enter the commit.
  await fs.writeFile(path.join(newLessonDir, 'new-lesson.pdf'), '%PDF generated\n', 'utf8')
  await fs.writeFile(path.join(newLessonDir, 'new-lesson.pptx'), 'PK generated\n', 'utf8')
  await fs.writeFile(path.join(newLessonDir, 'new-lesson.html'), '<!doctype html><title>Generated</title>\n', 'utf8')
  // Plugin temp files are not covered by SampleDecks's .gitignore patterns, so
  // the service itself must filter them from status and exclude them from staging.
  const tempExport = path.join(workspace.root, '.marp-export-deadbeef.md')
  await fs.writeFile(tempExport, '# temporary export input\n', 'utf8')
  const tempSave = path.join(newLessonDir, '.new-lesson.md.123.abcdef.marp-preview.tmp')
  await fs.writeFile(tempSave, 'temporary save\n', 'utf8')

  const status = await service.status({ workspaceId: 'marp' })
  assert.equal(status.repo.clean, false)
  assert.equal(status.repo.changedCount, 1)
  assert.equal(status.repo.untrackedCount, 1)
  assert.deepEqual(status.repo.changes, [{
    status: '??', path: 'lessons/geometry/new-lesson/new-lesson.md', untracked: true, staged: false,
  }])
  assert.equal(status.repo.pullBlockedReason, 'dirty')

  await assert.rejects(() => service.push({ workspaceId: 'marp' }), (error) =>
    error.code === 'untracked_files_need_confirmation' && error.status === 409 &&
      error.details.count === 1 && error.details.files.includes('lessons/geometry/new-lesson/new-lesson.md'))
  assert.equal(gitSync(workspace.root, ['--git-dir', workspace.bare, 'log', '-1', '--pretty=%s', 'master']), 'Initial lesson commit')
  assert.equal(gitTry(workspace.root, ['diff', '--cached', '--name-only']).stdout.trim(), '', 'a confirmation refusal must happen before staging')

  const pushed = await service.push({ workspaceId: 'marp', includeUntracked: true, message: 'Add geometry lesson' })
  assert.equal(pushed.committed, true)
  assert.equal(gitSync(workspace.root, ['--git-dir', workspace.bare, 'log', '-1', '--pretty=%s', 'master']), 'Add geometry lesson')
  const remoteTree = gitSync(workspace.root, ['--git-dir', workspace.bare, 'ls-tree', '-r', '--name-only', 'master']).split('\n')
  assert.ok(remoteTree.includes('lessons/geometry/new-lesson/new-lesson.md'))
  for (const forbidden of [
    'lessons/geometry/new-lesson/new-lesson.pdf',
    'lessons/geometry/new-lesson/new-lesson.pptx',
    'lessons/geometry/new-lesson/new-lesson.html',
    '.marp-export-deadbeef.md',
    'lessons/geometry/new-lesson/.new-lesson.md.123.abcdef.marp-preview.tmp',
  ]) {
    assert.equal(remoteTree.includes(forbidden), false, `${forbidden} must not be committed`)
  }
  assert.equal(pushed.repo.clean, true, 'leftover plugin temp files must not keep the workspace dirty')
  assert.equal(pushed.repo.untrackedCount, 0)
  assert.equal(await fs.stat(tempExport).then(() => true, () => false), true)
  assert.equal(await fs.stat(tempSave).then(() => true, () => false), true)

  // Ignored outputs and leftover temp files must not block a fast-forward pull.
  const other = path.join(workspace.base, 'other-clone')
  gitSync(workspace.base, ['clone', '-b', 'master', workspace.bare, other])
  await fs.writeFile(path.join(other, 'lessons', 'geometry', 'new-lesson', 'new-lesson.md'), DECK.replace('Demo lesson', 'Updated remotely'), 'utf8')
  gitSync(other, ['add', 'lessons/geometry/new-lesson/new-lesson.md'])
  commitAs(other, 'Update new lesson remotely', 'Remote Teacher', 'remote@example.invalid')
  gitSync(other, ['push', 'origin', 'master'])
  const pulled = await service.pull({ workspaceId: 'marp' })
  assert.equal(pulled.ok, true)
  assert.match(await fs.readFile(newLesson, 'utf8'), /Updated remotely/)
  assert.equal(pulled.repo.clean, true)
})

test('workspace push refuses newly generated deck exports that .gitignore does not exclude', async (t) => {
  const workspace = await makeDeckWorkspace(t)
  const service = workspaceService([{ id: 'marp', title: 'SampleDecks', path: workspace.root }], { cloneUrl: workspace.bare })
  t.after(() => service.dispose())

  const lessonDir = path.join(workspace.root, 'lessons', 'algebra', 'demo')
  // `!*-interactive.html` unignores this HTML; a deck whose stem is
  // `demo-interactive` would export to exactly this filename. Both new files
  // are otherwise valid untracked sources, so only the generated-export guard
  // can stop them.
  await fs.writeFile(path.join(lessonDir, 'demo-interactive.md'), DECK, 'utf8')
  await fs.writeFile(path.join(lessonDir, 'demo-interactive.html'), '<!doctype html><title>Interactive export</title>\n', 'utf8')

  const status = await service.status({ workspaceId: 'marp' })
  assert.equal(status.repo.untrackedCount, 2)
  await assert.rejects(() => service.push({ workspaceId: 'marp', includeUntracked: true, message: 'Add interactive export' }), (error) =>
    error.code === 'generated_export_staged' && error.status === 409 &&
      error.details.files.includes('lessons/algebra/demo/demo-interactive.html'))
  assert.equal(gitSync(workspace.root, ['--git-dir', workspace.bare, 'log', '-1', '--pretty=%s', 'master']), 'Initial lesson commit')
  assert.equal(gitTry(workspace.root, ['diff', '--cached', '--name-only']).stdout.trim(), '', 'a generated-export refusal must happen before staging')
})

test('workspace status handles missing repositories, local-only repositories, no workspace and nested parent repositories without initialising or walking up', async (t) => {
  // 1. A workspace folder without .git is never initialised by status or any action.
  const plainBase = await makeTemp(t, 'dsh-marp-git-norepo-')
  const plainRoot = path.join(plainBase, 'SampleDecks')
  await fs.mkdir(path.join(plainRoot, 'lessons', 'demo'), { recursive: true })
  await fs.writeFile(path.join(plainRoot, '.gitignore'), WORKSPACE_GITIGNORE, 'utf8')
  await fs.writeFile(path.join(plainRoot, 'lessons', 'demo', 'demo.md'), DECK, 'utf8')
  const plainService = workspaceService([{ id: 'plain', title: 'SampleDecks', path: plainRoot }])
  t.after(() => plainService.dispose())
  const plain = await plainService.status({ workspaceId: 'plain' })
  assert.equal(plain.repo.state, 'not_repository')
  assert.equal(plain.repo.initialized, false)
  assert.equal(plain.repo.path, await fs.realpath(plainRoot))
  assert.equal(plain.repo.hasRemote, false)
  assert.equal(plain.repo.canPull, false)
  assert.equal(plain.repo.canPush, false)
  assert.equal(plain.repo.pullBlockedReason, 'not_repository')
  await assert.rejects(() => plainService.push({ workspaceId: 'plain' }), (error) => error.code === 'git_not_initialized' && error.status === 409)
  await assert.rejects(() => plainService.pull({ workspaceId: 'plain' }), (error) => error.code === 'git_not_initialized' && error.status === 409)
  await assert.rejects(() => plainService.publish({ name: 'SampleDecks' }), (error) => error.code === 'publish_not_supported' && error.status === 409)
  assert.equal(await fs.stat(path.join(plainRoot, '.git')).then(() => true, () => false), false, 'status/actions must not create .git in a workspace')
  assert.deepEqual(await fs.readdir(plainRoot).then((names) => names.sort()), ['.gitignore', 'lessons'])

  // 2. An existing local repository with no remote is reported but cannot push/pull.
  const localWorkspace = await makeDeckWorkspace(t, { withRemote: false })
  const localService = workspaceService([{ id: 'local', title: 'SampleDecks', path: localWorkspace.root }])
  t.after(() => localService.dispose())
  const local = await localService.status({ workspaceId: 'local' })
  assert.equal(local.repo.state, 'ready')
  assert.equal(local.repo.initialized, true)
  assert.equal(local.repo.hasRemote, false)
  assert.deepEqual(local.repo.remotes, [])
  assert.equal(local.repo.remoteName, '')
  assert.equal(local.repo.canPush, false)
  assert.equal(local.repo.canPull, false)
  assert.equal(local.repo.pullBlockedReason, 'no_remote')
  assert.equal(local.repo.pushBlockedReason, 'no_remote')
  await assert.rejects(() => localService.push({ workspaceId: 'local' }), (error) => error.code === 'git_no_remote' && error.status === 409)
  await assert.rejects(() => localService.pull({ workspaceId: 'local' }), (error) => error.code === 'git_no_remote' && error.status === 409)

  // 3. No registered workspace gives a structured no_workspace status and refuses mutations.
  const none = workspaceService([])
  t.after(() => none.dispose())
  const noneStatus = await none.status()
  assert.equal(noneStatus.repo.state, 'no_workspace')
  assert.equal(noneStatus.repo.initialized, false)
  assert.equal(noneStatus.repo.path, '')
  assert.equal(noneStatus.repo.canPull, false)
  assert.equal(noneStatus.repo.canPush, false)
  assert.equal(noneStatus.repo.pullBlockedReason, 'no_workspace')
  await assert.rejects(() => none.push(), (error) => error.code === 'workspace_not_found' && error.status === 409)
  await assert.rejects(() => none.pull(), (error) => error.code === 'workspace_not_found' && error.status === 409)

  // 4. A workspace that is only a subfolder of a parent repository is NOT a
  //    repository target: Git must not commit to the parent.
  const parent = await makeTemp(t, 'dsh-marp-git-parent-')
  const nestedRoot = path.join(parent, 'SampleDecks')
  await fs.mkdir(nestedRoot, { recursive: true })
  await fs.writeFile(path.join(nestedRoot, 'demo.md'), DECK, 'utf8')
  gitSync(parent, ['init', '-b', 'master'])
  await fs.writeFile(path.join(parent, 'PARENT.md'), '# Parent repository\n', 'utf8')
  gitSync(parent, ['add', 'PARENT.md'])
  commitAs(parent, 'Parent commit')
  const parentHead = gitSync(parent, ['log', '-1', '--pretty=%H'])
  const nestedService = workspaceService([{ id: 'nested', title: 'SampleDecks', path: nestedRoot }])
  t.after(() => nestedService.dispose())
  const nested = await nestedService.status({ workspaceId: 'nested' })
  assert.equal(nested.repo.state, 'not_repository')
  assert.equal(nested.repo.initialized, false)
  assert.equal(nested.repo.path, await fs.realpath(nestedRoot))
  await assert.rejects(() => nestedService.push({ workspaceId: 'nested' }), (error) => error.code === 'git_not_initialized' && error.status === 409)
  assert.equal(gitSync(parent, ['log', '-1', '--pretty=%H']), parentHead, 'the parent repository must not gain a commit')
  assert.equal(await fs.stat(path.join(nestedRoot, '.git')).then(() => true, () => false), false)
})

test('workspace push supplies a missing identity per command and leaves the lesson repository local config untouched', async (t) => {
  const workspace = await makeDeckWorkspace(t)
  const emptyGlobalConfig = path.join(workspace.base, 'empty.gitconfig')
  await fs.writeFile(emptyGlobalConfig, '', 'utf8')
  const isolatedEnv = { ...process.env, GIT_CONFIG_GLOBAL: emptyGlobalConfig, GIT_CONFIG_NOSYSTEM: '1' }
  assert.notEqual(gitTry(workspace.root, ['config', '--get', 'user.name'], isolatedEnv).status, 0, 'test must hide any host Git identity')
  const service = workspaceService([{ id: 'marp', title: 'SampleDecks', path: workspace.root }], {
    cloneUrl: workspace.bare,
    env: isolatedEnv,
  })
  t.after(() => service.dispose())

  const deckPath = path.join(workspace.deckDir, 'demo.md')
  await fs.writeFile(deckPath, DECK.replace('First slide.', 'Edited with per-command identity.'), 'utf8')
  const pushed = await service.push({ workspaceId: 'marp', message: 'Lesson edit without local identity' })
  assert.equal(pushed.committed, true)
  assert.equal(gitSync(workspace.root, ['log', '-1', '--pretty=%an|%ae|%s']),
    'tester|4242+tester@users.noreply.github.com|Lesson edit without local identity')
  for (const key of ['user.name', 'user.email', 'credential.helper', 'core.autocrlf', 'core.eol']) {
    const result = gitTry(workspace.root, ['config', '--local', '--get', key])
    assert.notEqual(result.status, 0, `${key} must not be written to the lesson repository's local config`)
  }
  assert.equal(gitSync(workspace.root, ['--git-dir', workspace.bare, 'log', '-1', '--pretty=%s', 'master']), 'Lesson edit without local identity')
})

test('workspace status redacts credentials from remote URLs and reports GitHub metadata', async (t) => {
  const workspace = await makeDeckWorkspace(t, { withRemote: false })
  gitSync(workspace.root, ['remote', 'add', 'origin', 'https://example-secret@github.com/tester/SampleDecks.git'])
  gitSync(workspace.root, ['config', 'branch.master.remote', 'origin'])
  gitSync(workspace.root, ['config', 'branch.master.merge', 'refs/heads/master'])
  const service = workspaceService([{ id: 'marp', title: 'SampleDecks', path: workspace.root }], { cloneUrl: 'https://github.com/tester/SampleDecks.git' })
  t.after(() => service.dispose())

  const status = await service.status({ workspaceId: 'marp' })
  assert.equal(status.repo.remoteUrl, 'https://github.com/tester/SampleDecks.git')
  assert.equal(status.repo.remoteSlug, 'tester/SampleDecks')
  assert.equal(status.repo.htmlUrl, 'https://github.com/tester/SampleDecks')
  assert.equal(status.repo.remoteUrlKind, 'github')
  assert.deepEqual(status.repo.remotes, ['origin'])
  assert.equal(status.repo.remoteTracked, true)
  assert.equal(status.repo.upstream, 'origin/master')
  assert.ok(!JSON.stringify(status).includes('example-secret'), 'remote credentials must never reach the status payload')
})

test('Git API routes dispatch only the intended methods and validate payloads through the service', async (t) => {
  const calls = []
  const fakeGit = {
    async status(options) { calls.push(['status', options]); return { ok: true, account: { connected: false, supported: true }, repo: { state: 'not_repository', initialized: false }, login: { active: false, phase: 'idle' } } },
    async startLogin() { calls.push(['login']); return { started: true, login: { active: true, phase: 'browser' } } },
    async publish(payload) { calls.push(['publish', payload]); return { ok: true, repository: { htmlUrl: 'https://github.com/tester/test-plugin' }, repo: { clean: true } } },
    async push(payload) { calls.push(['push', payload]); return { ok: true, committed: true, repo: { clean: true } } },
    async pull(payload) { calls.push(['pull', payload]); return { ok: true, repo: { clean: true } } },
    dispose() { calls.push(['dispose']) },
  }
  const handler = createMarpPreviewHandler({ getWorkspaces: () => [], git: fakeGit })
  const server = http.createServer((request, response) => { void handler(request, response) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    handler.disposeGit()
    await new Promise((resolve) => server.close(resolve))
  })
  const endpoint = `http://127.0.0.1:${server.address().port}/api/marp-preview`
  const post = (route, payload) => fetch(`${endpoint}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })

  const status = await fetch(`${endpoint}/git/status`)
  assert.equal(status.status, 200)
  assert.equal((await status.json()).repo.initialized, false)
  assert.equal((await post('/git/login', {})).status, 200)
  const published = await post('/git/publish', { name: 'test-plugin', private: false, description: 'Desc' })
  assert.equal(published.status, 200)
  assert.equal((await published.json()).repository.htmlUrl, 'https://github.com/tester/test-plugin')
  assert.equal((await post('/git/push', { message: 'Update docs' })).status, 200)
  assert.equal((await post('/git/pull', {})).status, 200)
  const actions = calls.map((call) => call[0]).filter((action) => action !== 'status')
  assert.deepEqual(actions, ['login', 'publish', 'push', 'pull'])
  const publishCall = calls.find((call) => call[0] === 'publish')
  assert.equal(publishCall[1].name, 'test-plugin')
  assert.equal(publishCall[1].private, false)
  assert.equal(publishCall[1].description, 'Desc')
  const pushCall = calls.find((call) => call[0] === 'push')
  assert.equal(pushCall[1].message, 'Update docs')
  for (const [route, method] of [['/git/status', 'POST'], ['/git/login', 'GET'], ['/git/publish', 'GET'], ['/git/push', 'GET'], ['/git/pull', 'GET']]) {
    const response = await fetch(`${endpoint}${route}`, { method })
    assert.equal(response.status, 405, `${method} ${route} must be refused`)
  }
})
