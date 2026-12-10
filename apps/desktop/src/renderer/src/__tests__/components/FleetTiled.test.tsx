import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Project } from '@sagyou/core/types'
import { FleetView } from '../../components/ai/FleetView'
import { useFleetLayout } from '../../components/ai/fleet/fleetLayout'
import { retainFleetSelection } from '../../components/ai/fleet/fleetSelection'

vi.mock('../../components/ai/AgentTerminal', () => ({
  AgentTerminal: () => <pre data-testid="terminal" />,
  InteractiveTerminal: ({ runId, focused }: { runId: string; focused?: boolean }) => (
    <textarea data-testid="terminal" aria-label={runId} data-focused={String(!!focused)} />
  )
}))

const projects = [] as Project[]
const NONE = { sidebar: false, tabs: false, details: false }

const run = {
  id: 'run-1',
  dir: '/code',
  task: 'Corrigir bug',
  model: 'Codex',
  startedAt: Date.now(),
  log: '',
  interactive: true,
  approvals: [] as unknown[],
  questions: [] as unknown[]
}
const shell = (n: number): { id: string; number: number; folder: string; startedAt: number } => ({
  id: `shell:${n}`,
  number: n,
  folder: 'ana',
  startedAt: n
})

let open: ReturnType<typeof vi.fn>
let setPrefs: ReturnType<typeof vi.fn>

function setup({
  runs = [run],
  shells = [shell(1)],
  fleetTiled = true,
  fleetHidden = NONE,
  servers = [] as unknown[]
} = {}): void {
  const off = (): ReturnType<typeof vi.fn> => vi.fn(() => vi.fn())
  setPrefs = vi.fn().mockResolvedValue({})
  open = vi.fn().mockResolvedValue({ success: true, terminal: shell(9) })
  window.electronAPI ??= {} as never
  window.electronAPI.desktop = {
    getPrefs: vi.fn().mockResolvedValue({ fleetHidden, fleetTiled }),
    setPrefs
  } as never
  window.electronAPI.rcServers = {
    list: vi.fn().mockResolvedValue({ supported: true, servers }),
    onChanged: off()
  } as never
  window.electronAPI.terminals = {
    list: vi.fn().mockResolvedValue(shells),
    open,
    close: vi.fn().mockResolvedValue({ success: true }),
    onChanged: off()
  } as never
  window.electronAPI.ai ??= {} as never
  window.electronAPI.ai.harnesses = { status: vi.fn().mockResolvedValue([]) } as never
  window.electronAPI.ai.codeAgent = {
    status: vi.fn().mockResolvedValue({ running: true, runs, log: '', hint: null }),
    onStarted: off(),
    onOutput: off(),
    onProgress: off(),
    onExit: off(),
    onAutoChanged: off(),
    onApproveRequest: off(),
    onApprovalClosed: off(),
    onQuestion: off(),
    onHint: off(),
    onArchived: off()
  } as never
}

const pane = (name: string): HTMLElement => screen.getByRole('group', { name: `Painel ${name}` })
const panes = (): number => screen.queryAllByRole('group', { name: /^Painel / }).length
const focused = (id: string): string | null =>
  screen.getByRole('textbox', { name: id }).getAttribute('data-focused')
const press = (init: Parameters<typeof fireEvent.keyDown>[1]): void => {
  act(() => {
    fireEvent.keyDown(window, init)
  })
}

beforeEach(() => {
  retainFleetSelection(null)
  useFleetLayout.setState({
    hidden: NONE,
    tiled: false,
    tiling: false,
    showingSession: false,
    waiting: 0
  })
  setup()
})

describe('lado a lado', () => {
  it('o botão liga e desliga, e é lembrado', async () => {
    setup({ fleetTiled: false })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    const button = await screen.findByRole('button', { name: 'Lado a lado' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(panes()).toBe(0)
    await user.click(button)
    expect(setPrefs).toHaveBeenLastCalledWith({ fleetTiled: true })
    expect(panes()).toBe(2)
  })

  it('só aparece com duas ou mais sessões', async () => {
    setup({ runs: [], shells: [shell(1)] })
    render(<FleetView projects={projects} />)
    expect(await screen.findByRole('textbox', { name: 'shell:1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lado a lado' })).toBeNull()
    expect(panes()).toBe(0)
  })

  it('um painel por sessão, com × só no terminal comum, e o inspetor da sessão ativa', async () => {
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await screen.findByRole('group', { name: 'Painel Terminal 1' })
    expect(panes()).toBe(2)
    expect(focused('run-1')).toBe('true')
    expect(screen.getByRole('complementary', { name: 'Inspetor' })).toBeInTheDocument()
    expect(
      within(pane('Corrigir bug')).queryByRole('button', { name: 'Fechar terminal' })
    ).toBeNull()

    await user.click(screen.getByRole('textbox', { name: 'shell:1' }))
    expect(focused('shell:1')).toBe('true')
    expect(focused('run-1')).toBe('false')
    expect(screen.queryByRole('complementary', { name: 'Inspetor' })).toBeNull()

    await user.click(within(pane('Terminal 1')).getByRole('button', { name: 'Fechar terminal' }))
    expect(screen.getByText('Fechar este terminal?')).toBeInTheDocument()
  })

  it('Alt+setas muda o painel, Ctrl+Shift+M amplia e volta', async () => {
    render(<FleetView projects={projects} />)
    await screen.findByRole('group', { name: 'Painel Terminal 1' })
    press({ key: 'ArrowRight', altKey: true })
    expect(focused('shell:1')).toBe('true')
    press({ code: 'KeyM', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(1)
    expect(pane('Terminal 1')).toBeInTheDocument()
    press({ code: 'KeyM', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(2)
  })

  it('Ctrl+Shift+Enter abre mais um terminal na pasta do usuário', async () => {
    render(<FleetView projects={projects} />)
    await screen.findByRole('group', { name: 'Painel Terminal 1' })
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true })
    })
    expect(open).toHaveBeenCalledWith({ projectId: null, rootPath: '' })
    expect(panes()).toBe(3)
  })

  it('a aprovação aparece dentro do painel que a pediu, mesmo sem ser o ativo', async () => {
    setup({
      runs: [{ ...run, approvals: [{ id: 'a1', name: 'delete_task', resumo: 'Apagar X' }] }]
    })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await screen.findByRole('group', { name: 'Painel Terminal 1' })
    await user.click(screen.getByRole('textbox', { name: 'shell:1' }))
    expect(within(pane('Corrigir bug')).getByText(/Apagar X/)).toBeInTheDocument()
  })

  it('com tudo escondido as linhas dos painéis somem', async () => {
    setup({ fleetHidden: { sidebar: true, tabs: true, details: true } })
    render(<FleetView projects={projects} />)
    await screen.findByRole('button', { name: 'Mostrar barras' })
    expect(panes()).toBe(2)
    expect(screen.queryByRole('button', { name: 'Fechar terminal' })).toBeNull()
  })

  it('a aba de um servidor aparece sozinha', async () => {
    setup({
      servers: [{ projectId: 'p1', name: 'Um', state: 'running', enabled: true }]
    })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await user.click(await screen.findByRole('button', { name: /^Servidor: Um/ }))
    expect(panes()).toBe(0)
    expect(useFleetLayout.getState().tiling).toBe(false)
  })
})
