// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { registerShellTerminalHandlers } from '../handlers/shell-terminals'
import type { ShellTerminals } from '../modules/terminal/shell-terminals'

vi.mock('node-pty', () => ({ spawn: vi.fn() }))

type Handler = (event: unknown, ...args: unknown[]) => unknown

function fakeManager(): ShellTerminals {
  return {
    list: vi.fn(() => []),
    open: vi.fn(() => ({ success: false as const, error: 'x' })),
    input: vi.fn(() => true),
    resize: vi.fn(() => true),
    snapshot: vi.fn(() => ({ log: 'oi', cols: 90, rows: 20 })),
    close: vi.fn(() => true),
    closeAll: vi.fn()
  }
}

function setup(canOpen = (): boolean => true): {
  manager: ShellTerminals
  handlers: Map<string, Handler>
  invoke: (channel: string, ...args: unknown[]) => unknown
} {
  const handlers = new Map<string, Handler>()
  const manager = fakeManager()
  registerShellTerminalHandlers(
    { handle: (channel: string, fn: never) => handlers.set(channel, fn) } as never,
    manager,
    { canOpen }
  )
  const invoke = (channel: string, ...args: unknown[]): unknown =>
    handlers.get(channel)!({}, ...args)
  return { manager, handlers, invoke }
}

describe('terminal:* handlers', () => {
  it('registra só os canais do terminal comum', () => {
    expect([...setup().handlers.keys()].sort()).toEqual([
      'terminal:close',
      'terminal:input',
      'terminal:list',
      'terminal:open',
      'terminal:reconnect',
      'terminal:resize'
    ])
  })

  it.each(['run1', 'server:p1', 'shell:', 7, undefined])('recusa o id %s', (id) => {
    const { manager, invoke } = setup()
    for (const channel of [
      'terminal:input',
      'terminal:resize',
      'terminal:reconnect',
      'terminal:close'
    ])
      expect(invoke(channel, id, 'x', 20)).toMatchObject({ success: false })
    expect(manager.input).not.toHaveBeenCalled()
    expect(manager.close).not.toHaveBeenCalled()
  })

  it('recusa entrada vazia ou grande demais e tamanho fora dos limites', () => {
    const { manager, invoke } = setup()
    expect(invoke('terminal:input', 'shell:a', '')).toMatchObject({ success: false })
    expect(invoke('terminal:input', 'shell:a', 'x'.repeat(8001))).toMatchObject({ success: false })
    expect(invoke('terminal:resize', 'shell:a', 5, 2)).toMatchObject({ success: false })
    expect(manager.input).not.toHaveBeenCalled()
    expect(manager.resize).not.toHaveBeenCalled()
  })

  it('repassa o que é válido', () => {
    const { manager, invoke } = setup()
    expect(invoke('terminal:input', 'shell:a', 'dir\r')).toEqual({ success: true })
    expect(invoke('terminal:resize', 'shell:a', 100, 30)).toEqual({ success: true })
    expect(invoke('terminal:reconnect', 'shell:a')).toEqual({
      success: true,
      log: 'oi',
      cols: 90,
      rows: 20
    })
    expect(invoke('terminal:close', 'shell:a')).toEqual({ success: true })
    invoke('terminal:open', { projectId: null, rootPath: '' })
    expect(manager.open).toHaveBeenCalledWith({ projectId: null, rootPath: '' })
  })

  it('não abre com a janela escondida ou sem foco', () => {
    const { manager, invoke } = setup(() => false)
    expect(invoke('terminal:open', { projectId: null, rootPath: '' })).toEqual({
      success: false,
      error: 'Não foi possível abrir o terminal.'
    })
    expect(manager.open).not.toHaveBeenCalled()
  })
})
