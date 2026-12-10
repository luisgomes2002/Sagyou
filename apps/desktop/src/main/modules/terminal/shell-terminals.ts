// Plain terminals of this PC in the Sessões de código screen (spec
// docs/specs/2026-12-09-terminal-fleet.md). Not an agent run: no worktree, MCP,
// approval, handoff or archive, and nothing typed or printed is ever stored
// beyond the short in-memory buffer used to redraw the screen.
//
// The renderer never names a program or a free folder: it asks for the user's
// home or for an active code root of a project, and main picks the shell.
import { posix, win32 } from 'path'
import { startAgentPty, type AgentPty, type AgentPtySpawner } from '../agent/agent-pty'
import { resolveAgentSessionRoot } from '../agent/agent-session-root'

export const MAX_SHELL_TERMINALS = 10
const MAX_SHELL_LOG = 8_000
const MAX_PROJECT_ID = 64
const MAX_ROOT_PATH = 4_096

export const SHELL_TERMINAL_TEXT = {
  missingFolder: 'Essa pasta não existe neste PC.',
  failed: 'Não foi possível abrir o terminal.',
  limit: `Limite de ${MAX_SHELL_TERMINALS} terminais abertos. Feche um para abrir outro.`
} as const

export interface ShellTerminalView {
  /** `shell:<uuid>`, also the id of its terminal in the renderer. */
  id: string
  /** The "Terminal N" of its tab: the lowest number free when it opened. */
  number: number
  /** Name of the folder it started in. */
  folder: string
  startedAt: number
}

export type ShellOpenResult =
  | { success: true; terminal: ShellTerminalView }
  | { success: false; error: string }

export interface ShellProject {
  id: string
  archived?: boolean
  codePaths?: { id: string; path: string }[]
  activeCodePathIds?: string[]
}

export interface ShellTerminalsDeps {
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  homeDir: string
  findProject: (id: string) => ShellProject | null
  fileExists: (path: string) => boolean
  isDirectory: (path: string) => boolean
  spawner?: AgentPtySpawner
  now: () => number
  newId: () => string
  onOutput: (id: string, chunk: string) => void
  onExit: (id: string, code: number | null) => void
  onChanged: () => void
  /** Ids and codes only: never what was typed, printed or where. */
  log: (event: string, data: Record<string, string | number | null>) => void
}

export interface ShellTerminals {
  list(): ShellTerminalView[]
  open(request: unknown): ShellOpenResult
  input(id: string, data: string): boolean
  resize(id: string, cols: number, rows: number): boolean
  snapshot(id: string): { log: string; cols: number; rows: number } | null
  close(id: string): boolean
  /** The app is quitting: ends every shell without telling the screen. */
  closeAll(): void
}

/**
 * `[usuario@pc pasta]$ ` in colour, on Windows. Runs after the user's profile and
 * only replaces PowerShell's own default prompt, never one the profile defined.
 * Single quotes everywhere else: the script travels on the command line.
 */
export const PROMPT_SCRIPT = [
  `if ($function:prompt.ToString().Contains('"PS $($executionContext.SessionState.Path.CurrentLocation)$(''>'' * ($nestedPromptLevel + 1)) "')) {`,
  'function global:prompt {',
  '$e = [char]27;',
  '$here = $executionContext.SessionState.Path.CurrentLocation.ProviderPath;',
  "$leaf = if ($here -eq $HOME) { '~' } else { Split-Path -Leaf $here };",
  "$e + '[1;32m[' + $env:USERNAME + '@' + $env:COMPUTERNAME.ToLower() + $e + '[0m ' + $e + '[1;34m' + $leaf + $e + '[1;32m]' + $e + '[0m$ '",
  '}',
  '}'
].join(' ')

/** The program a "Terminal" runs, by full path so a planted file in the start folder never wins. */
export function resolveShellCommand(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  exists: (path: string) => boolean
): { command: string; args: string[] } {
  if (platform !== 'win32') {
    const shell = env.SHELL
    return {
      command: shell && posix.isAbsolute(shell) && exists(shell) ? shell : '/bin/bash',
      args: []
    }
  }
  const pwsh = (env.PATH ?? env.Path ?? '')
    .split(';')
    .filter((dir) => win32.isAbsolute(dir))
    .map((dir) => win32.join(dir, 'pwsh.exe'))
    .find(exists)
  const windowsPowerShell = win32.join(
    env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe'
  )
  return {
    command: pwsh ?? windowsPowerShell,
    args: ['-NoLogo', '-NoExit', '-Command', PROMPT_SCRIPT]
  }
}

/** The user's environment, without what Sagyou and Electron added for themselves. */
export function shellEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !/^(SAGYOU|ELECTRON)_/i.test(key))
  )
}

interface Entry {
  view: ShellTerminalView
  pty: AgentPty
  log: string
  cols: number
  rows: number
}

export function createShellTerminals(deps: ShellTerminalsDeps): ShellTerminals {
  const live = new Map<string, Entry>()
  const paths = deps.platform === 'win32' ? win32 : posix

  /** The start folder of a request, or null when it asks for something it may not. */
  const startFolder = (request: unknown): string | null => {
    if (!request || typeof request !== 'object') return null
    const { projectId, rootPath } = request as { projectId?: unknown; rootPath?: unknown }
    if (typeof rootPath !== 'string' || rootPath.length > MAX_ROOT_PATH) return null
    if (projectId === null) return rootPath ? null : deps.homeDir
    if (typeof projectId !== 'string' || projectId.length > MAX_PROJECT_ID || !rootPath) return null
    const project = deps.findProject(projectId)
    if (!project || project.archived) return null
    try {
      // Only called with a folder: without one it would answer the private agent workspace.
      return resolveAgentSessionRoot({
        projectId,
        requestPath: rootPath,
        project,
        userDataDir: ''
      }).dir
    } catch {
      return null
    }
  }

  const freeNumber = (): number => {
    const used = new Set([...live.values()].map((entry) => entry.view.number))
    let number = 1
    while (used.has(number)) number++
    return number
  }

  const forget = (id: string, code: number | null): void => {
    if (!live.delete(id)) return
    deps.log('terminal_closed', { id, code })
    deps.onExit(id, code)
    deps.onChanged()
  }

  const kill = (entry: Entry): void => {
    try {
      entry.pty.kill()
    } catch {
      // Already gone.
    }
  }

  return {
    list: () => [...live.values()].map((entry) => entry.view).sort((a, b) => a.number - b.number),

    open(request) {
      const cwd = startFolder(request)
      if (!cwd) return { success: false, error: SHELL_TERMINAL_TEXT.failed }
      if (!deps.isDirectory(cwd))
        return { success: false, error: SHELL_TERMINAL_TEXT.missingFolder }
      if (live.size >= MAX_SHELL_TERMINALS)
        return { success: false, error: SHELL_TERMINAL_TEXT.limit }

      const id = `shell:${deps.newId()}`
      const view: ShellTerminalView = {
        id,
        number: freeNumber(),
        folder: paths.basename(cwd) || cwd,
        startedAt: deps.now()
      }
      const entry: Entry = { view, pty: null as never, log: '', cols: 100, rows: 30 }
      try {
        entry.pty = startAgentPty(
          {
            ...resolveShellCommand(deps.platform, deps.env, deps.fileExists),
            cwd,
            env: shellEnv(deps.env),
            cols: entry.cols,
            rows: entry.rows,
            onData: (chunk) => {
              if (live.get(id) !== entry) return
              entry.log = (entry.log + chunk).slice(-MAX_SHELL_LOG)
              deps.onOutput(id, chunk)
            },
            onExit: (code) => forget(id, code)
          },
          deps.spawner
        )
      } catch {
        deps.log('terminal_failed', { id })
        return { success: false, error: SHELL_TERMINAL_TEXT.failed }
      }
      live.set(id, entry)
      deps.log('terminal_opened', { id })
      deps.onChanged()
      return { success: true, terminal: view }
    },

    input(id, data) {
      const entry = live.get(id)
      if (!entry) return false
      try {
        entry.pty.write(data)
        return true
      } catch {
        return false
      }
    },

    resize(id, cols, rows) {
      const entry = live.get(id)
      if (!entry) return false
      try {
        entry.pty.resize(cols, rows)
      } catch {
        return false
      }
      entry.cols = cols
      entry.rows = rows
      return true
    },

    snapshot(id) {
      const entry = live.get(id)
      return entry ? { log: entry.log, cols: entry.cols, rows: entry.rows } : null
    },

    close(id) {
      const entry = live.get(id)
      if (!entry) return false
      forget(id, null)
      kill(entry)
      return true
    },

    closeAll() {
      const entries = [...live.values()]
      live.clear()
      entries.forEach(kill)
    }
  }
}
