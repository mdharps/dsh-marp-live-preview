import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { openTerminalWindow, terminalLaunchCandidates } from '../lib/terminal.js'

const windowsEnv = {
  LOCALAPPDATA: 'C:\\Users\\teacher\\AppData\\Local',
  SystemRoot: 'C:\\Windows',
}

test('Windows tries Windows Terminal then falls back to PowerShell', () => {
  const candidates = terminalLaunchCandidates('C:\\Lessons\\algebra & geometry', {
    platform: 'win32',
    env: windowsEnv,
  })
  assert.deepEqual(candidates.map((candidate) => candidate.launcher), ['windows-terminal', 'powershell'])
  assert.equal(candidates[0].command, 'C:\\Users\\teacher\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe')
  assert.deepEqual(candidates[0].args, ['-d', 'C:\\Lessons\\algebra & geometry'])
  assert.equal(candidates[1].command, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')

  const withoutTerminalPath = terminalLaunchCandidates('C:\\Lessons', {
    platform: 'win32',
    env: { SystemRoot: 'C:\\Windows' },
  })
  assert.deepEqual(withoutTerminalPath.map((candidate) => candidate.launcher), ['powershell'])
})

test('terminal launch passes the folder as cwd without a shell and falls back after a spawn error', async () => {
  const calls = []
  const spawnImpl = (command, args, options) => {
    calls.push({ command, args, options })
    const child = new EventEmitter()
    child.unref = () => { child.unrefCalled = true }
    Promise.resolve().then(() => {
      if (calls.length === 1) child.emit('error', new Error('Windows Terminal did not start'))
      else child.emit('spawn')
    })
    return child
  }
  const result = await openTerminalWindow('C:\\Lessons\\a folder; $(no shell)', {
    platform: 'win32',
    env: windowsEnv,
    spawnImpl,
  })
  assert.equal(result.launcher, 'powershell')
  assert.equal(calls.length, 2)
  assert.deepEqual(calls.map((call) => call.options.cwd), ['C:\\Lessons\\a folder; $(no shell)', 'C:\\Lessons\\a folder; $(no shell)'])
  assert.equal(calls.every((call) => call.options.shell === undefined && call.options.stdio === 'ignore' && call.options.detached === true && call.options.windowsHide === false), true)
  assert.deepEqual(calls[1].args, ['-NoLogo', '-NoExit'])
})

test('terminal launch reports when no launcher can start', async () => {
  const spawnImpl = () => {
    const child = new EventEmitter()
    child.unref = () => {}
    Promise.resolve().then(() => child.emit('error', new Error('cannot launch')))
    return child
  }
  await assert.rejects(
    () => openTerminalWindow('/tmp/lesson', { platform: 'linux', spawnImpl }),
    /only supported on Windows and macOS/,
  )
  await assert.rejects(
    () => openTerminalWindow('C:\\Lessons', { platform: 'win32', env: windowsEnv, spawnImpl }),
    /cannot launch/,
  )
})
