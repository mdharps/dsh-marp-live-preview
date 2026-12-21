import { Fragment, createElement as h, useCallback, useEffect, useRef, useState } from 'react'

const GIT_API = '/api/marp-preview/git'
const MAX_VISIBLE_CHANGES = 12
const GITHUB_PATH = 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z'

export function GithubIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={GITHUB_PATH} />
    </svg>
  )
}

function cleanWorkspaceId(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : ''
}

async function gitRequest(route, { method = 'GET', body, workspaceId } = {}) {
  const selector = cleanWorkspaceId(workspaceId)
  const query = method === 'GET' && selector ? `?workspaceId=${encodeURIComponent(selector)}` : ''
  const payload = method === 'GET'
    ? undefined
    : { ...(body ?? {}), ...(selector ? { workspaceId: selector } : {}) }
  let response
  try {
    response = await fetch(`${GIT_API}/${route}${query}`, {
      method,
      headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    })
  } catch {
    throw new Error('The Marp preview Host could not be reached. Reload DSH and try again.')
  }
  let data = null
  try { data = await response.json() } catch { /* non-JSON service error */ }
  if (!response.ok || data?.ok === false) {
    const error = new Error(data?.message || `GitHub request failed (HTTP ${response.status}).`)
    error.code = data?.code
    error.status = response.status
    error.details = data
    throw error
  }
  return data
}

function initialsFor(account) {
  const source = String(account?.name || account?.login || 'GH').trim()
  const initials = source.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()
  return initials || 'GH'
}

function pullBlockedKey(reason) {
  switch (reason) {
    case 'dirty': return 'githubPullBlockedDirty'
    case 'no_upstream': return 'githubPullBlockedNoUpstream'
    case 'no_remote': return 'githubPullBlockedNoRemote'
    case 'detached': return 'githubPullBlockedDetached'
    case 'unborn': return 'githubPullBlockedUnborn'
    case 'operation_in_progress': return 'githubPullBlockedOperation'
    default: return 'githubPullBlockedDefault'
  }
}

function resolveRepoState(repo) {
  if (!repo) return ''
  if (typeof repo.state === 'string' && repo.state.length > 0) return repo.state
  if (repo.available === false) return 'git_missing'
  return repo.initialized ? 'ready' : 'not_repository'
}

/**
 * GitHub login and Git sync for the active deck home folder, not the
 * plugin's own source repository. Sign-in is delegated to Git Credential
 * Manager (browser OAuth, OS credential vault); this component only receives
 * account metadata and repository state for the workspace selected by the
 * Host. It never sends a filesystem path, remote URL or branch name.
 */
export function GithubSyncDialog({ t, onClose, workspaceId = null, beforeSync }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [commitMessage, setCommitMessage] = useState('')
  const [includeUntracked, setIncludeUntracked] = useState(false)
  const aliveRef = useRef(true)
  const busyRef = useRef(false)
  const refreshSeqRef = useRef(0)
  const wasLoginActiveRef = useRef(false)

  const targetWorkspaceId = cleanWorkspaceId(workspaceId)
  const untrackedSignature = data?.repo && Array.isArray(data.repo.changes)
    ? data.repo.changes.filter((change) => change?.untracked).map((change) => change.path).join('\n')
    : ''
  const untrackedCountHint = data?.repo?.untrackedCount ?? 0

  const refresh = useCallback(async (quiet = false) => {
    const seq = ++refreshSeqRef.current
    try {
      const next = await gitRequest('status', { workspaceId: targetWorkspaceId })
      if (aliveRef.current && seq === refreshSeqRef.current) {
        setData(next)
        if (!quiet) setError('')
      }
    } catch (requestError) {
      if (aliveRef.current && seq === refreshSeqRef.current && !quiet) {
        setError(requestError.message || String(requestError))
      }
    } finally {
      if (aliveRef.current && seq === refreshSeqRef.current && !quiet) setLoading(false)
    }
  }, [targetWorkspaceId])

  useEffect(() => {
    aliveRef.current = true
    setData(null)
    setLoading(true)
    setError('')
    setNotice('')
    setCommitMessage('')
    setIncludeUntracked(false)
    void refresh(false)
    const timer = setInterval(() => { void refresh(true) }, 1500)
    return () => {
      aliveRef.current = false
      clearInterval(timer)
    }
  }, [refresh])

  // A confirmation applies only to the exact list of untracked files the user
  // saw. Any change from polling clears it until they confirm again.
  useEffect(() => {
    setIncludeUntracked(false)
  }, [targetWorkspaceId, untrackedSignature, untrackedCountHint])

  useEffect(() => {
    const active = Boolean(data?.login?.active)
    if (active) {
      wasLoginActiveRef.current = true
      return
    }
    if (wasLoginActiveRef.current) {
      wasLoginActiveRef.current = false
      if (data?.account?.connected) setNotice(t('githubLoginSuccess', { login: data.account.login }))
    }
  }, [data?.login?.active, data?.account?.connected, data?.account?.login, t])

  async function run(name, action, { sync = false } = {}) {
    if (busyRef.current) return null
    busyRef.current = true
    setBusy(name)
    setError('')
    setNotice('')
    try {
      if (sync) {
        let ready = true
        try {
          ready = beforeSync ? await beforeSync() : true
        } catch (prepareError) {
          setError(prepareError?.message || String(prepareError))
          return null
        }
        if (ready === false) {
          setError(t('githubSaveBeforeSyncFailed'))
          return null
        }
      }
      return await action()
    } catch (actionError) {
      setError(actionError.message || String(actionError))
      return null
    } finally {
      busyRef.current = false
      setBusy('')
      void refresh(true)
    }
  }

  async function signIn() {
    const result = await run('login', () => gitRequest('login', { method: 'POST', body: {} }))
    if (result?.login) setData((previous) => (previous ? { ...previous, login: result.login } : previous))
  }

  async function cancelSignIn() {
    const result = await run('cancelLogin', () => gitRequest('login/cancel', { method: 'POST', body: {} }))
    if (result?.login) setData((previous) => (previous ? { ...previous, login: result.login } : previous))
  }

  async function push() {
    const result = await run('push', () => gitRequest('push', {
      method: 'POST',
      workspaceId: targetWorkspaceId,
      body: { message: commitMessage, includeUntracked },
    }), { sync: true })
    if (result) {
      if (result.repo) setData((previous) => (previous ? { ...previous, repo: result.repo, account: result.account ?? previous.account } : previous))
      setCommitMessage('')
      setIncludeUntracked(false)
      setNotice(result.committed ? t('githubPushedCommit', { commit: result.commit }) : t('githubPushedClean'))
    }
  }

  async function pull() {
    const result = await run('pull', () => gitRequest('pull', {
      method: 'POST',
      workspaceId: targetWorkspaceId,
      body: {},
    }), { sync: true })
    if (result) {
      if (result.repo) setData((previous) => (previous ? { ...previous, repo: result.repo, account: result.account ?? previous.account } : previous))
      setNotice(t('githubPulled'))
    }
  }

  if (!data && loading) {
    return (
      <section className="mp-github-dialog" role="dialog" aria-modal="true" aria-labelledby="mp-github-title">
        <header className="mp-github-head">
          <div className="mp-github-title-group">
            <span className="mp-github-mark"><GithubIcon size={20} /></span>
            <div><h2 id="mp-github-title">{t('githubTitle')}</h2><p>{t('githubLoading')}</p></div>
          </div>
          <button type="button" className="mp-github-close" onClick={onClose} aria-label={t('githubClose')} title={t('githubClose')} autoFocus>×</button>
        </header>
      </section>
    )
  }

  const account = data?.account
  const repo = data?.repo
  const login = data?.login
  const connected = Boolean(account?.connected)
  const loginActive = Boolean(login?.active)
  const unavailable = !data
  const repoState = resolveRepoState(repo)
  const repoReady = repoState === 'ready'
  const hasRemote = repo?.hasRemote ?? Boolean(repo?.remoteUrl)
  const changes = Array.isArray(repo?.changes) ? repo.changes : []
  const changedCount = repo?.changedCount ?? changes.length
  const untrackedCount = repo?.untrackedCount ?? changes.filter((change) => change.untracked).length
  const hasUntracked = untrackedCount > 0
  const remotes = Array.isArray(repo?.remotes) ? repo.remotes : (hasRemote ? ['origin'] : [])
  const canPull = typeof repo?.canPull === 'boolean'
    ? repo.canPull
    : Boolean(repoReady && hasRemote && repo?.upstream && repo?.clean !== false && !repo?.detached)
  const canPush = typeof repo?.canPush === 'boolean'
    ? repo.canPush
    : Boolean(repoReady && hasRemote && !repo?.detached)
  const pullBlockedReason = repo?.pullBlockedReason || (!canPull && repoReady
    ? (!hasRemote ? 'no_remote' : (!repo?.upstream ? 'no_upstream' : (repo?.clean === false ? 'dirty' : 'default')))
    : '')
  const pullReason = repoReady && !canPull ? t(pullBlockedKey(pullBlockedReason)) : ''
  const pushBlocked = repoReady && hasRemote && connected && !canPush
  const visibleChanges = changes.slice(0, MAX_VISIBLE_CHANGES)
  const hiddenChanges = Math.max(0, changedCount - visibleChanges.length)
  const commitBlocked = hasUntracked && !includeUntracked

  return (
    <section className="mp-github-dialog" role="dialog" aria-modal="true" aria-labelledby="mp-github-title">
      <header className="mp-github-head">
        <div className="mp-github-title-group">
          <span className="mp-github-mark"><GithubIcon size={20} /></span>
          <div>
            <h2 id="mp-github-title">{t('githubTitle')}</h2>
            <p>{t('githubSubtitle')}</p>
          </div>
        </div>
        <button type="button" className="mp-github-close" onClick={onClose} aria-label={t('githubClose')} title={t('githubClose')} autoFocus>×</button>
      </header>

      <div className="mp-github-body">
        {unavailable && (
          <div className="mp-github-banner is-error" role="alert">
            <span aria-hidden="true">!</span><div><strong>{t('githubStatusFailed')}</strong><p>{error || t('githubStatusFailedHint')}</p></div>
          </div>
        )}

        {account && (
          <section className="mp-github-card mp-github-account" aria-label={t('githubAccountLabel')}>
            <div className="mp-github-account-row">
              <div className="mp-github-identity">
                <span className={`mp-github-avatar${connected ? ' is-on' : ''}`} aria-hidden="true">
                  {connected ? initialsFor(account) : <GithubIcon size={22} />}
                </span>
                <div className="mp-github-identity-copy">
                  <strong>{connected ? (account.name || account.login) : t('githubSignedOut')}</strong>
                  <span>{connected ? `@${account.login} · ${t('githubConnected')}` : t('githubSignedOutHint')}</span>
                </div>
              </div>
              {connected && !loginActive && (
                <button type="button" className="mp-quiet-button mp-github-small-button" onClick={() => { void signIn() }} disabled={Boolean(busy)}>
                  {busy === 'login' ? t('githubSigningIn') : t('githubSignInAgain')}
                </button>
              )}
            </div>

            {!account.supported && (
              <div className="mp-github-inline-warning" role="alert">
                {t('githubGcmMissing')}
              </div>
            )}

            {account.supported && !connected && account.error && !loginActive && (
              <div className="mp-github-inline-warning" role="alert">{account.error}</div>
            )}

            {account.supported && !connected && !loginActive && (
              <button type="button" className="mp-primary-button mp-github-login-button" onClick={() => { void signIn() }} disabled={Boolean(busy)}>
                <GithubIcon size={16} />
                {busy === 'login' ? t('githubSigningIn') : t('githubSignIn')}
              </button>
            )}

            {loginActive && (
              <div className="mp-github-login-wait" role="status">
                <span className="mp-github-spinner" aria-hidden="true" />
                <div><strong>{t('githubWaitingBrowser')}</strong><p>{t('githubWaitingHint')}</p></div>
              </div>
            )}

            {login && !loginActive && login.phase === 'error' && login.error && (
              <div className="mp-github-inline-warning" role="alert">
                <span>{login.error}</span>
                <button type="button" className="mp-quiet-button mp-github-small-button" onClick={() => { void signIn() }} disabled={Boolean(busy)}>{t('githubSignInAgain')}</button>
              </div>
            )}

            {loginActive && (
              <div className="mp-github-actions">
                <button type="button" className="mp-quiet-button mp-github-small-button" onClick={() => { void cancelSignIn() }} disabled={Boolean(busy)}>
                  {busy === 'cancelLogin' ? t('githubCancellingSignIn') : t('githubCancelSignIn')}
                </button>
              </div>
            )}

            {connected && (
              <p className="mp-github-fineprint">{t('githubAccountNote')}</p>
            )}
          </section>
        )}

        {repo && (
          <section className="mp-github-card mp-github-repo" aria-label={t('githubRepoSection')}>
            <div className="mp-github-section-head">
              <div>
                <h3>{t('githubRepoSection')}</h3>
                <p>{t('githubRepoHint')}</p>
              </div>
              {repoReady && (
                <span className={`mp-github-state${hasRemote ? (repo.clean ? ' is-ok' : ' is-warn') : ''}`}>
                  {hasRemote ? (repo.clean ? t('githubClean') : t('githubChanged', { count: changedCount })) : t('githubLocalOnly')}
                </span>
              )}
            </div>
            {repo.path && (
              <div className="mp-github-path" title={repo.path}>{t('githubFolder', { path: repo.path })}</div>
            )}

            {repoState === 'git_missing' && (
              <div className="mp-github-inline-warning" role="alert">{t('githubGitMissing')}</div>
            )}

            {repoState === 'no_workspace' && (
              <p className="mp-github-explain">{t('githubNoWorkspace')}</p>
            )}

            {repoState === 'not_repository' && (
              <p className="mp-github-explain">{t('githubNotRepo')}</p>
            )}

            {repoState === 'error' && (
              <div className="mp-github-inline-warning" role="alert">{repo.error || t('githubStatusFailed')}</div>
            )}

            {repoReady && (
              <>
                <div className="mp-github-repo-meta">
                  <span>{t('githubBranch', { branch: repo.branch || '—' })}</span>
                  {repo.upstream && <span>{t('githubUpstream', { upstream: repo.upstream })}</span>}
                  {remotes.length > 0 && <span>{t('githubRemotes', { remotes: remotes.join(', ') })}</span>}
                  {repo.ahead > 0 && <span>{t('githubAhead', { count: repo.ahead })}</span>}
                  {repo.behind > 0 && <span>{t('githubBehind', { count: repo.behind })}</span>}
                </div>

                {hasRemote && (
                  <div className="mp-github-remote">
                    <div>
                      <strong>{repo.remoteSlug || t('githubRemoteLocal')}</strong>
                      {repo.htmlUrl
                        ? <a href={repo.htmlUrl} target="_blank" rel="noreferrer">{t('githubOpenOnGithub')} ↗</a>
                        : <span className="mp-github-remote-url" title={repo.remoteUrl}>{repo.remoteUrl}</span>}
                    </div>
                  </div>
                )}

                {!repo.clean && changes.length > 0 && (
                  <ul className="mp-github-changes" aria-label={t('githubChangedFilesLabel')}>
                    {visibleChanges.map((change) => (
                      <li key={`${change.status}-${change.path}`}>
                        <span className={`mp-github-change-code is-${String(change.status || '').replace(/[^A-Za-z?]/g, '')}`}>{change.status}</span>
                        {change.untracked && <span className="mp-github-more">{t('githubUntrackedBadge')}</span>}
                        <span title={change.path}>{change.path}</span>
                      </li>
                    ))}
                    {hiddenChanges > 0 && <li className="mp-github-more">{t('githubMoreChanges', { count: hiddenChanges })}</li>}
                  </ul>
                )}

                {!hasRemote && (
                  <p className="mp-github-explain">{t('githubNoRemote')}</p>
                )}

                {hasRemote && hasUntracked && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={includeUntracked}
                        onChange={(event) => setIncludeUntracked(event.target.checked)}
                        disabled={Boolean(busy) || !connected}
                        style={{ flex: '0 0 auto', width: '14px', height: '14px', margin: '1px 0 0', padding: 0, accentColor: 'var(--dsw-alias-brand-primary)' }}
                      />
                      <span style={{ color: 'var(--dsw-alias-label-primary)', fontSize: '11.5px', fontWeight: 600, lineHeight: 1.5 }}>
                        {t('githubIncludeUntracked', { count: untrackedCount })}
                      </span>
                    </label>
                    <p className="mp-github-hint">{t('githubUntrackedHint')}</p>
                  </div>
                )}

                {hasRemote && (
                  <div className="mp-github-form">
                    {!connected && <p className="mp-github-require">{t('githubSignInToManage')}</p>}
                    <label>
                      <span>{t('githubCommitMessage')}</span>
                      <input value={commitMessage} onChange={(event) => setCommitMessage(event.target.value)} disabled={Boolean(busy) || !connected} placeholder={t('githubCommitPlaceholder')} />
                    </label>
                    <p className="mp-github-hint">{t('githubPullHint')}</p>
                    {pullReason && <p className="mp-github-hint">{pullReason}</p>}
                    {pushBlocked && <p className="mp-github-hint">{t('githubPushBlocked')}</p>}
                    <div className="mp-github-actions">
                      <button
                        type="button"
                        className="mp-primary-button"
                        onClick={() => { void push() }}
                        disabled={Boolean(busy) || !connected || !canPush || commitBlocked}
                        title={commitBlocked ? t('githubUntrackedHint') : undefined}
                      >
                        {busy === 'push' ? t('githubPushing') : (repo.clean ? t('githubPushOnly') : t('githubCommitPush'))}
                      </button>
                      <button
                        type="button"
                        className="mp-quiet-button"
                        onClick={() => { void pull() }}
                        disabled={Boolean(busy) || !connected || !canPull}
                        title={pullReason || (!connected ? t('githubSignInToManage') : undefined)}
                      >
                        {busy === 'pull' ? t('githubPulling') : t('githubPull')}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {repoState !== 'error' && repo.error && !['git_missing', 'not_repository', 'no_workspace'].includes(repoState) && (
              <div className="mp-github-inline-warning" role="alert">{repo.error}</div>
            )}
          </section>
        )}

        {error && (
          <div className="mp-github-banner is-error" role="alert">
            <span aria-hidden="true">!</span><div><p>{error}</p></div>
          </div>
        )}
        {notice && (
          <div className="mp-github-banner is-success" role="status">
            <span aria-hidden="true">✓</span><div><p>{notice}</p></div>
          </div>
        )}

        <p className="mp-github-footer">{t('githubFooter')}</p>
      </div>
    </section>
  )
}
