import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Project } from '@sagyou/core/types'
import { FleetView } from '../../components/ai/FleetView'
import { isSidebarHidden, useFleetLayout } from '../../components/ai/fleet/fleetLayout'
import { retainFleetSelection } from '../../components/ai/fleet/fleetSelection'

vi.mock('../../components/ai/AgentTerminal', () => ({
  AgentTerminal: () => <pre data-testid="terminal" />,
  InteractiveTerminal: () => <pre data-testid="terminal" />
}))

const projects = [{ id: 'p1', name: 'Projeto Um', codePaths: [] }] as unknown as Project[]

const NONE = { sidebar: false, tabs: false, details: false }
const ALL = { sidebar: true, tabs: true, details: true }

const run = {
  id: 'run-1',
  dir: '/code',
  task: 'Corrigir bug',
  model: 'Codex',
  startedAt: Date.now(),
  log: '',
  interactive: true,
  approvals: [],
  questions: []
}

let setPrefs: ReturnType<typeof vi.fn>

function setup(runs: unknown[] = [run], fleetHidden = NONE): void {
  setPrefs = vi.fn().mockResolvedValue({})
  const off = (): ReturnType<typeof vi.fn> => vi.fn(() => vi.fn())
  window.electronAPI ??= {} as never
  window.electronAPI.desktop = {
    getPrefs: vi.fn().mockResolvedValue({ fleetHidden }),
    setPrefs
  } as never
  window.electronAPI.rcServers = undefined as never
  window.electronAPI.terminals = {
    list: vi.fn().mockResolvedValue([]),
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

const shortcut = (): void => {
  fireEvent.keyDown(window, { code: 'KeyF', ctrlKey: true, shiftKey: true })
}

const parts = (): { tabs: unknown; inspector: unknown; header: unknown } => ({
  tabs: screen.queryByRole('navigation', { name: 'Sessões' }),
  inspector: screen.queryByRole('complementary', { name: 'Inspetor' }),
  header: screen.queryByRole('heading', { name: 'Corrigir bug' })
})

beforeEach(() => {
  retainFleetSelection(null)
  useFleetLayout.setState({ hidden: NONE, showingSession: false, waiting: 0 })
  setup()
})

describe('esconder barras', () => {
  it('cada barra tem o próprio botão de fechar, que esconde só ela e lembra', async () => {
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    const inspector = await screen.findByRole('complementary', { name: 'Inspetor' })
    await user.click(within(inspector).getByRole('button', { name: 'Esconder detalhes' }))
    expect(parts().inspector).toBeNull()
    expect(parts().header).not.toBeNull()
    expect(setPrefs).toHaveBeenLastCalledWith({ fleetHidden: { ...NONE, details: true } })
    await user.click(screen.getByRole('button', { name: 'Mostrar detalhes' }))
    expect(parts().inspector).not.toBeNull()

    const tabs = screen.getByRole('navigation', { name: 'Sessões' })
    // The sidebar closes from the sidebar itself, not from the session tabs.
    expect(within(tabs).queryByRole('button', { name: /Barra|Detalhes/ })).toBeNull()
    await user.click(within(tabs).getByRole('button', { name: 'Esconder abas' }))
    expect(setPrefs).toHaveBeenLastCalledWith({ fleetHidden: { ...NONE, tabs: true } })
  })

  it('Ctrl+Shift+F esconde tudo e o cabeçalho, de novo mostra; Escape não muda nada', async () => {
    render(<FleetView projects={projects} />)
    const terminal = await screen.findByTestId('terminal')

    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
    expect(parts().tabs).not.toBeNull()

    act(shortcut)
    expect(parts()).toEqual({ tabs: null, inspector: null, header: null })
    expect(setPrefs).toHaveBeenLastCalledWith({ fleetHidden: ALL })
    expect(screen.getByTestId('terminal')).toBe(terminal)

    act(shortcut)
    expect(parts().tabs).not.toBeNull()
    expect(parts().header).not.toBeNull()
    expect(screen.getByTestId('terminal')).toBe(terminal)
  })

  it('relê a escolha deste PC ao abrir', async () => {
    setup([run], ALL)
    render(<FleetView projects={projects} />)
    expect(await screen.findByRole('button', { name: 'Mostrar barras' })).toBeInTheDocument()
    expect(parts().tabs).toBeNull()
  })

  it('com só as abas escondidas, "Mostrar abas" traz só elas', async () => {
    setup([run], { ...NONE, tabs: true, sidebar: true })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await user.click(await screen.findByRole('button', { name: 'Mostrar abas' }))
    expect(parts().tabs).not.toBeNull()
    expect(setPrefs).toHaveBeenLastCalledWith({ fleetHidden: { ...NONE, sidebar: true } })
  })

  it('com tudo escondido, "Mostrar barras" mostra tudo', async () => {
    setup([run], ALL)
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await user.click(await screen.findByRole('button', { name: 'Mostrar barras' }))
    expect(setPrefs).toHaveBeenLastCalledWith({ fleetHidden: NONE })
  })

  it('o cartão de aprovação continua na tela e o botão diz quantas aguardam', async () => {
    setup(
      [{ ...run, approvals: [{ id: 'a1', name: 'delete_task', resumo: 'Apagar tarefa X' }] }],
      ALL
    )
    render(<FleetView projects={projects} />)
    expect(
      await screen.findByRole('button', { name: 'Mostrar barras · 1 aguardando' })
    ).toBeInTheDocument()
    expect(screen.getByText(/Apagar tarefa X/)).toBeInTheDocument()
  })

  it('na tela Nova sessão as barras aparecem sempre', async () => {
    setup([], ALL)
    render(<FleetView projects={projects} />)
    expect(await screen.findByText('Nenhum agente ativo')).toBeInTheDocument()
    expect(parts().tabs).not.toBeNull()
    expect(screen.queryByRole('button', { name: /^Mostrar barras/ })).toBeNull()
  })

  it('a barra do app só some na tela de sessões, com uma sessão aberta', () => {
    const state = { hidden: ALL, showingSession: true }
    expect(isSidebarHidden(state, 'ai')).toBe(true)
    expect(isSidebarHidden(state, 'board')).toBe(false)
    expect(isSidebarHidden({ ...state, showingSession: false }, 'ai')).toBe(false)
    expect(isSidebarHidden({ hidden: NONE, showingSession: true }, 'ai')).toBe(false)
  })
})
