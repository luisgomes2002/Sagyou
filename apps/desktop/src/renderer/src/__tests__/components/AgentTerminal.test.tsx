import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const xterm = vi.hoisted(() => {
  const instances: Array<{
    cols: number
    rows: number
    write: ReturnType<typeof vi.fn>
    resize: ReturnType<typeof vi.fn>
    reset: ReturnType<typeof vi.fn>
    open: ReturnType<typeof vi.fn>
    refresh: ReturnType<typeof vi.fn>
    dispose: ReturnType<typeof vi.fn>
    loadAddon: ReturnType<typeof vi.fn>
    onData: ReturnType<typeof vi.fn>
    getSelection: ReturnType<typeof vi.fn>
    scrollToLine: ReturnType<typeof vi.fn>
    focus: ReturnType<typeof vi.fn>
    selectAll: ReturnType<typeof vi.fn>
    clearSelection: ReturnType<typeof vi.fn>
    attachCustomKeyEventHandler: ReturnType<typeof vi.fn>
    options: Record<string, unknown>
    key: (event: Partial<KeyboardEvent>) => boolean
    buffer: { active: { viewportY: number; baseY: number } }
  }> = []
  let input: ((data: string) => void) | undefined
  const Terminal = vi.fn(function (options: { cols?: number; rows?: number }) {
    let keys: ((event: KeyboardEvent) => boolean) | undefined
    const instance = {
      options: options as Record<string, unknown>,
      focus: vi.fn(),
      selectAll: vi.fn(),
      clearSelection: vi.fn(),
      attachCustomKeyEventHandler: vi.fn((handler: (event: KeyboardEvent) => boolean) => {
        keys = handler
      }),
      key: (event: Partial<KeyboardEvent>) =>
        keys!({ type: 'keydown', preventDefault: () => {}, ...event } as KeyboardEvent),
      cols: options.cols ?? 80,
      rows: options.rows ?? 24,
      write: vi.fn((_data: string, callback?: () => void) => callback?.()),
      resize: vi.fn(function (cols: number, rows: number) {
        instance.cols = cols
        instance.rows = rows
      }),
      reset: vi.fn(),
      open: vi.fn(),
      refresh: vi.fn(),
      dispose: vi.fn(),
      loadAddon: vi.fn(),
      onData: vi.fn((listener: (data: string) => void) => {
        input = listener
        return { dispose: vi.fn() }
      }),
      scrollToLine: vi.fn(),
      buffer: { active: { viewportY: 0, baseY: 0 } },
      getSelection: vi.fn(() => '')
    }
    instances.push(instance)
    return instance
  })
  const FitAddon = vi.fn(function () {
    return { fit: vi.fn() }
  })
  return { instances, Terminal, FitAddon, input: (data: string) => input?.(data) }
})

vi.mock('@xterm/xterm', () => ({ Terminal: xterm.Terminal }))
vi.mock('@xterm/addon-fit', () => ({ FitAddon: xterm.FitAddon }))
vi.mock('@xterm/xterm/css/xterm.css', () => ({}))

import { AgentTerminal } from '../../components/ai/AgentTerminal'
import { disposeAllLiveTerminals } from '../../components/ai/liveTerminals'
import { useFleetLayout } from '../../components/ai/fleet/fleetLayout'

class ResizeObserverMock {
  observe = vi.fn()
  disconnect = vi.fn()
}

type OutputListener = (payload: { runId: string; chunk: string }) => void
type ExitListener = (payload: { runId: string; code: number }) => void

describe('AgentTerminal', () => {
  let emitOutput: OutputListener
  let emitExit: ExitListener

  const props = (runId: string): Parameters<typeof AgentTerminal>[0] & { interactive: true } => ({
    interactive: true as const,
    runId,
    log: '',
    running: true,
    onInput: async () => {},
    onResize: async () => {}
  })

  beforeEach(() => {
    xterm.instances.length = 0
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1)
    )
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    if (!window.electronAPI) window.electronAPI = {} as never
    window.electronAPI.ai ??= {} as never
    window.electronAPI.ai.codeAgent = {
      terminalReconnect: vi.fn(async () => ({
        success: true,
        log: 'restored\\r\\n',
        cols: 132,
        rows: 48
      })),
      onOutput: vi.fn((listener: OutputListener) => {
        emitOutput = listener
        return vi.fn()
      }),
      onExit: vi.fn((listener: ExitListener) => {
        emitExit = listener
        return vi.fn()
      })
    } as never
  })

  afterEach(() => {
    disposeAllLiveTerminals()
  })

  it('reconnects the existing PTY buffer and forwards raw input', async () => {
    const onInput = vi.fn(async () => {})
    render(
      <AgentTerminal {...props('run-owned')} initialCols={100} initialRows={30} onInput={onInput} />
    )

    const terminal = xterm.instances[0]
    await waitFor(() => expect(terminal.resize).toHaveBeenCalledWith(132, 48))
    expect(terminal.write).toHaveBeenCalledWith('restored\\r\\n', expect.any(Function))
    expect(window.electronAPI.ai.codeAgent.terminalReconnect).toHaveBeenCalledWith('run-owned')

    await act(async () => xterm.input('\u0003\u001b[A'))
    expect(onInput).toHaveBeenCalledWith('\u0003\u001b[A')
  })

  it('writes PTY chunks straight from the output event, only for its own run', async () => {
    render(<AgentTerminal {...props('run-owned')} />)
    const terminal = xterm.instances[0]
    await waitFor(() => expect(terminal.write).toHaveBeenCalled())
    terminal.write.mockClear()

    act(() => {
      emitOutput({ runId: 'run-owned', chunk: '\u001b[2J frame' })
      emitOutput({ runId: 'run-other', chunk: 'not mine' })
    })

    expect(terminal.write).toHaveBeenCalledOnce()
    expect(terminal.write).toHaveBeenCalledWith('\u001b[2J frame', expect.any(Function))
  })

  // Switching sessions used to dispose the xterm and rebuild it from main's last
  // 8000 raw characters, which start mid-redraw for a full-screen CLI: the
  // screen came back blank or scrambled until the CLI repainted.
  it('keeps the same terminal alive across a session switch and feeds it while hidden', async () => {
    const { rerender } = render(<AgentTerminal {...props('run-A')} />)
    const terminalA = xterm.instances[0]
    await waitFor(() => expect(terminalA.write).toHaveBeenCalled())

    rerender(<AgentTerminal {...props('run-B')} />)
    await waitFor(() => expect(xterm.instances).toHaveLength(2))
    terminalA.write.mockClear()

    act(() => emitOutput({ runId: 'run-A', chunk: 'while hidden' }))
    expect(terminalA.write).toHaveBeenCalledWith('while hidden', expect.any(Function))

    rerender(<AgentTerminal {...props('run-A')} />)

    expect(xterm.instances).toHaveLength(2)
    expect(terminalA.dispose).not.toHaveBeenCalled()
    expect(terminalA.open).toHaveBeenCalledOnce()
    expect(window.electronAPI.ai.codeAgent.terminalReconnect).toHaveBeenCalledTimes(2)
  })

  it('disposes the terminal when its PTY exits', async () => {
    const { unmount } = render(<AgentTerminal {...props('run-owned')} />)
    const terminal = xterm.instances[0]
    await waitFor(() => expect(terminal.write).toHaveBeenCalled())
    unmount()
    expect(terminal.dispose).not.toHaveBeenCalled()

    act(() => emitExit({ runId: 'run-owned', code: 0 }))
    expect(terminal.dispose).toHaveBeenCalledOnce()
  })

  it('looks like a Linux terminal: monospace stack, Tango colours, no window chrome', () => {
    const { container } = render(<AgentTerminal {...props('run-owned')} />)
    const options = xterm.instances[0].options
    expect(options.fontFamily).toBe(
      '"JetBrains Mono", "Ubuntu Mono", "DejaVu Sans Mono", "Liberation Mono", "Cascadia Mono", Consolas, monospace'
    )
    expect(options.fontSize).toBe(13)
    expect(options.lineHeight).toBe(1.2)
    expect(options.theme).toMatchObject({
      background: '#101014',
      foreground: '#d3d7cf',
      cursor: '#d3d7cf',
      selectionBackground: '#4a4a55',
      black: '#2e3436',
      red: '#cc0000',
      green: '#4e9a06',
      blue: '#3465a4',
      white: '#d3d7cf',
      brightBlack: '#555753',
      brightWhite: '#eeeeec'
    })
    expect(container.querySelector('.rounded-full')).toBeNull()
    expect(container.querySelector('.terminal-surface')).not.toBeNull()
    expect(screen.queryByText(/terminal: ativo/)).toBeNull()
  })

  it('copies the selection, or everything when nothing is selected', async () => {
    const writeText = vi.fn()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<AgentTerminal {...props('run-owned')} />)
    const terminal = xterm.instances[0]

    terminal.getSelection.mockReturnValue('só isto')
    fireEvent.click(screen.getByRole('button', { name: 'Copiar seleção ou conteúdo do terminal' }))
    expect(writeText).toHaveBeenLastCalledWith('só isto')
    expect(terminal.selectAll).not.toHaveBeenCalled()

    terminal.getSelection.mockReturnValueOnce('').mockReturnValue('tela inteira\n\n')
    act(() => {
      terminal.key({ ctrlKey: true, shiftKey: true, code: 'KeyC' })
    })
    expect(terminal.selectAll).toHaveBeenCalled()
    expect(terminal.clearSelection).toHaveBeenCalled()
    expect(writeText).toHaveBeenLastCalledWith('tela inteira')
  })

  it('keeps its own shortcuts away from the program and lets Ctrl+C through', () => {
    render(<AgentTerminal {...props('run-owned')} />)
    const terminal = xterm.instances[0]
    expect(terminal.key({ ctrlKey: true, shiftKey: true, code: 'KeyC' })).toBe(false)
    expect(terminal.key({ ctrlKey: true, shiftKey: true, code: 'KeyF' })).toBe(false)
    expect(terminal.key({ ctrlKey: true, shiftKey: true, code: 'KeyW' })).toBe(false)
    expect(terminal.key({ ctrlKey: true, code: 'KeyW' })).toBe(true)
    expect(terminal.key({ ctrlKey: true, code: 'KeyC' })).toBe(true)
    expect(terminal.key({ code: 'Escape' })).toBe(true)
  })

  it('feeds a plain terminal from its own channels and drops it on exit', async () => {
    let output: (payload: { id: string; chunk: string }) => void = () => {}
    let exit: (payload: { id: string }) => void = () => {}
    window.electronAPI.terminals = {
      reconnect: vi.fn(async () => ({ success: true, log: 'PS C:\\> ', cols: 90, rows: 20 })),
      onOutput: vi.fn((listener: typeof output) => {
        output = listener
        return vi.fn()
      }),
      onExit: vi.fn((listener: typeof exit) => {
        exit = listener
        return vi.fn()
      })
    } as never
    render(<AgentTerminal {...props('shell:abc')} />)
    const terminal = xterm.instances[0]
    await waitFor(() => expect(terminal.resize).toHaveBeenCalledWith(90, 20))
    expect(window.electronAPI.terminals.reconnect).toHaveBeenCalledWith('shell:abc')

    act(() => output({ id: 'shell:abc', chunk: 'dir' }))
    expect(terminal.write).toHaveBeenLastCalledWith('dir', expect.any(Function))
    act(() => exit({ id: 'shell:abc' }))
    expect(terminal.dispose).toHaveBeenCalledOnce()
  })

  // xterm rejects `cols: undefined` with a console error: servers and plain
  // terminals open without a known size.
  it('gives xterm no size at all when none is known yet', () => {
    render(<AgentTerminal {...props('run-owned')} />)
    expect(xterm.instances[0].options).not.toHaveProperty('cols')
    expect(xterm.instances[0].options).not.toHaveProperty('rows')
  })

  it('keeps the screen and session shortcuts away from the program', () => {
    render(<AgentTerminal {...props('run-owned')} />)
    const terminal = xterm.instances[0]
    expect(terminal.key({ ctrlKey: true, code: 'Digit3' })).toBe(false)
    expect(terminal.key({ altKey: true, code: 'Digit2' })).toBe(false)
    expect(terminal.key({ ctrlKey: true, code: 'Tab' })).toBe(false)
    expect(terminal.key({ ctrlKey: true, altKey: true, code: 'Digit2' })).toBe(true)
  })

  it('gives the pane shortcuts to the screen only while the grid is up', () => {
    render(<AgentTerminal {...props('run-owned')} />)
    const terminal = xterm.instances[0]
    const keys = [
      { altKey: true, key: 'ArrowLeft', code: 'ArrowLeft' },
      { ctrlKey: true, shiftKey: true, code: 'Enter' },
      { ctrlKey: true, shiftKey: true, code: 'KeyM' }
    ]
    expect(keys.map((key) => terminal.key(key))).toEqual([true, true, true])
    useFleetLayout.setState({ tiling: true })
    expect(keys.map((key) => terminal.key(key))).toEqual([false, false, false])
    useFleetLayout.setState({ tiling: false })
  })

  it('takes the keyboard when its pane is the active one', () => {
    render(<AgentTerminal {...props('run-owned')} focused />)
    expect(xterm.instances[0].focus).toHaveBeenCalled()
  })
})
