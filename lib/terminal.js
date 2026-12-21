import { spawn } from 'node:child_process'
import path from 'node:path'

/**
 * Return the terminal commands this computer can try, in order. The launcher
 * is a separate console window (never an iframe) rooted at the validated deck
 * folder. Only paths are passed to the launcher; no shell command is built.
 *
 * @param {string} directory
 * @param {{platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv}} [options]
 */
export function terminalLaunchCandidates(directory, { platform = process.platform, env = process.env } = {}) {
  if (platform === 'win32') {
    const candidates = []
    if (env.LOCALAPPDATA) {
      const windowsTerminal = path.join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'wt.exe')
      // App-execution aliases can throw EACCES from stat(), so probe them by
      // spawning rather than existsSync(). A missing alias errors and the
      // PowerShell fallback below takes over.
      candidates.push({
        launcher: 'windows-terminal',
        command: windowsTerminal,
        args: ['-d', directory],
      })
    }
    const systemRoot = env.SystemRoot || env.windir || 'C:\\Windows'
    candidates.push({
      launcher: 'powershell',
      command: path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: ['-NoLogo', '-NoExit'],
    })
    return candidates
  }
  if (platform === 'darwin') {
    return [{ launcher: 'terminal', command: 'open', args: ['-a', 'Terminal', directory] }]
  }
  return []
}

/** @param {ReturnType<typeof spawn>} child */
function waitForSpawn(child) {
  return new Promise((resolve, reject) => {
    let settled = false
    child.once('error', (error) => {
      if (settled) return
      settled = true
      reject(error)
    })
    child.once('spawn', () => {
      if (settled) return
      settled = true
      child.unref()
      resolve()
    })
  })
}

/**
 * Open a detached terminal window in `directory`. Windows Terminal is preferred
 * when installed; the built-in PowerShell console is the fallback. Spawning
 * uses an argument array, so spaces and shell metacharacters in folder names
 * are never interpreted as commands.
 *
 * @param {string} directory
 * @param {{
 *   platform?: NodeJS.Platform,
 *   env?: NodeJS.ProcessEnv,
 *   spawnImpl?: typeof spawn,
 * }} [options]
 */
export async function openTerminalWindow(directory, {
  platform = process.platform,
  env = process.env,
  spawnImpl = spawn,
} = {}) {
  const candidates = terminalLaunchCandidates(directory, { platform, env })
  if (candidates.length === 0) {
    throw new Error('Opening a terminal window is only supported on Windows and macOS.')
  }
  let lastError
  for (const candidate of candidates) {
    try {
      const child = spawnImpl(candidate.command, candidate.args, {
        cwd: directory,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      })
      await waitForSpawn(child)
      return { launcher: candidate.launcher }
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new Error('No terminal application is available on this computer.')
}
