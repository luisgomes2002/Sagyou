// IPC of the plain terminals (spec docs/specs/2026-12-09-terminal-fleet.md).
// Registered after protectDataIpc: nothing is opened or typed while the Sagyou
// is locked. The renderer names a folder it may use (checked by the manager) or
// a terminal it already shows; the bytes are bounded like the Fleet's.
import type { IpcMain } from 'electron'
import { isAgentTerminalInput, isAgentTerminalSize } from '../modules/agent/agent-pty'
import type { ShellOpenResult, ShellTerminals } from '../modules/terminal/shell-terminals'

export type ShellTerminalResult = { success: true } | { success: false; error: string }

const INVALID = {
  terminal: { success: false, error: 'Terminal indisponível.' },
  input: { success: false, error: 'Entrada de terminal inválida.' },
  size: { success: false, error: 'Tamanho de terminal inválido.' }
} as const

const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^shell:[\w-]{1,64}$/.test(value)

export function registerShellTerminalHandlers(
  ipcMain: IpcMain,
  manager: ShellTerminals,
  /**
   * A shell is one call away from the page, so it only opens while the user is at
   * the window: a script running in a hidden or background window gets nothing.
   */
  { canOpen }: { canOpen: () => boolean }
): void {
  ipcMain.handle('terminal:list', () => manager.list())

  ipcMain.handle(
    'terminal:open',
    (_, request: unknown): ShellOpenResult =>
      canOpen()
        ? manager.open(request)
        : { success: false, error: 'Não foi possível abrir o terminal.' }
  )

  ipcMain.handle('terminal:input', (_, id: unknown, data: unknown): ShellTerminalResult => {
    if (!validId(id)) return INVALID.terminal
    if (!isAgentTerminalInput(data)) return INVALID.input
    return manager.input(id, data) ? { success: true } : INVALID.terminal
  })

  ipcMain.handle(
    'terminal:resize',
    (_, id: unknown, cols: unknown, rows: unknown): ShellTerminalResult => {
      if (!validId(id)) return INVALID.terminal
      if (!isAgentTerminalSize(cols, rows)) return INVALID.size
      return manager.resize(id, cols as number, rows as number)
        ? { success: true }
        : INVALID.terminal
    }
  )

  ipcMain.handle(
    'terminal:reconnect',
    (
      _,
      id: unknown
    ): { success: boolean; log?: string; cols?: number; rows?: number; error?: string } => {
      const snapshot = validId(id) ? manager.snapshot(id) : null
      return snapshot ? { success: true, ...snapshot } : INVALID.terminal
    }
  )

  ipcMain.handle('terminal:close', (_, id: unknown): ShellTerminalResult => {
    return validId(id) && manager.close(id) ? { success: true } : INVALID.terminal
  })
}
