import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { FleetView } from '../../components/ai/FleetView'
import type { Project } from '@sagyou/core/types'
import { useKanbanStore } from '../../store/kanban'
import { retainFleetSelection } from '../../components/ai/fleet/fleetSelection'
import type { RcServerView } from '../../utils/rcServers'

// xterm needs a real canvas/matchMedia; the terminal itself is covered by AgentTerminal.test.
vi.mock('../../components/ai/AgentTerminal', () => ({
  AgentTerminal: ({ log }: { log: string }) => <pre data-testid="terminal">{log}</pre>,
  InteractiveTerminal: ({ runId }: { runId: string }) => (
    <pre data-testid="server-terminal">{runId}</pre>
  )
}))

// FleetView is a pure view over the code-agent state from the main process.
// The code-agent IPC is mocked; the component fetches status, runs, and
// listens to events.

const projects = [
  { id: 'p1', name: 'Projeto Um', codePaths: [{ path: '/home/user/projeto-um' }] },
  { id: 'p2', name: 'Projeto Dois', codePaths: [{ path: '/home/user/projeto-dois' }] }
] as Project[]

/** A running code-agent mock (what status() returns). */
function makeRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'run-1',
    dir: '/home/user/projeto-um',
    task: 'Corrigir bug no login',
    model: 'gpt-4',
    startedAt: Date.now() - 60_000,
    log: '[tool] ler_arquivo\n[resultado] App.tsx lido\n',
    hint: null,
    progress: { step: 3, maxSteps: 40, promptTokens: 1500, completionTokens: 300 },
    approval: null,
    ...overrides
  }
}

beforeEach(() => {
  useKanbanStore.setState({ activeProjectId: 'p1' })
  if (!window.electronAPI) {
    // @ts-expect-error partial mock for tests
    window.electronAPI = {}
  }
  window.electronAPI.ai ??= {} as never
  window.electronAPI.ai.codeAgent = {
    status: vi.fn().mockResolvedValue({ running: false, runs: [], log: '', hint: null }),
    run: vi.fn(),
    stop: vi.fn(),
    terminalInput: vi.fn(),
    terminalResize: vi.fn().mockResolvedValue({ success: true }),
    setAuto: vi.fn().mockResolvedValue(undefined),
    onStarted: vi.fn(() => vi.fn()),
    onOutput: vi.fn(() => vi.fn()),
    onProgress: vi.fn(() => vi.fn()),
    onExit: vi.fn(() => vi.fn()),
    onAutoChanged: vi.fn(() => vi.fn()),
    onApproveRequest: vi.fn(() => vi.fn()),
    onQuestion: vi.fn(() => vi.fn()),
    onHint: vi.fn(() => vi.fn()),
    onArchived: vi.fn(() => vi.fn()),
    runs: vi.fn().mockResolvedValue([]),
    runGet: vi.fn().mockResolvedValue(null),
    runRenew: vi.fn().mockResolvedValue(undefined),
    diff: vi
      .fn()
      .mockResolvedValue({ patch: '', files: [], truncated: false, omittedNewFiles: [] }),
    approve: vi.fn()
  } as never
  window.electronAPI.rcServers = {
    list: vi.fn().mockResolvedValue({ supported: true, servers: [] }),
    stop: vi.fn().mockResolvedValue({ success: true, result: 'ok' }),
    terminalInput: vi.fn().mockResolvedValue({ success: true }),
    terminalResize: vi.fn().mockResolvedValue({ success: true }),
    onChanged: vi.fn(() => vi.fn())
  } as never
  window.electronAPI.terminals = {
    list: vi.fn().mockResolvedValue([]),
    open: vi.fn(),
    close: vi.fn().mockResolvedValue({ success: true }),
    input: vi.fn().mockResolvedValue({ success: true }),
    resize: vi.fn().mockResolvedValue({ success: true }),
    onChanged: vi.fn(() => vi.fn())
  } as never
  window.electronAPI.ai.harnesses = {
    status: vi.fn().mockResolvedValue([
      {
        id: 'codex',
        label: 'Codex',
        installed: true,
        capabilities: {
          interactiveTerminal: 'available',
          createSession: 'available',
          resumeSession: 'unknown',
          modelSelection: 'unknown',
          modelStatus: 'unknown',
          permissionPrompts: 'available',
          cancellation: 'available',
          mcp: 'available',
          localInstructionDiscovery: 'unknown'
        }
      }
    ])
  } as never
})

/** Set up one mock code-agent run via the status call. */
function oneRun(overrides: Record<string, unknown> = {}): void {
  const run = makeRun(overrides)
  ;(window.electronAPI.ai.codeAgent.status as ReturnType<typeof vi.fn>).mockResolvedValue({
    running: true,
    runs: [run],
    log: run.log,
    hint: null
  })
}

/** Set up two mock code-agent runs. */
function twoRuns(): void {
  const runA = makeRun({ id: 'run-A', task: 'tarefa A', dir: '/home/user/projeto-um' })
  const runB = makeRun({ id: 'run-B', task: 'tarefa B', dir: '/home/user/projeto-dois' })
  ;(window.electronAPI.ai.codeAgent.status as ReturnType<typeof vi.fn>).mockResolvedValue({
    running: true,
    runs: [runA, runB],
    log: '',
    hint: null
  })
}

describe('FleetView', () => {
  it('offers a new session when nothing is running', async () => {
    render(<FleetView projects={projects} />)
    expect(await screen.findByText('Nenhum agente ativo')).toBeInTheDocument()
    expect(screen.getByText('Ativas · 0')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Projeto da sessão' })).toBeInTheDocument()
  })

  it('shows progress and prevents duplicate clicks while opening a native terminal', async () => {
    let finishStart:
      | ((value: { success: boolean; runId: string; dir: string; agent: string }) => void)
      | null = null
    ;(window.electronAPI.ai.codeAgent.run as ReturnType<typeof vi.fn>).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishStart = resolve
        })
    )
    const projectWithRoot = [
      {
        ...projects[0],
        codePaths: [{ id: 'root-1', path: '/home/user/projeto-um' }],
        activeCodePathIds: ['root-1']
      }
    ] as Project[]
    const user = userEvent.setup()
    render(<FleetView projects={projectWithRoot} />)

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Projeto da sessão' }),
      'p1'
    )
    await user.click(screen.getByRole('button', { name: 'Abrir sessão' }))

    expect(screen.getAllByRole('button', { name: 'Abrindo terminal…' })[0]).toBeDisabled()
    expect(window.electronAPI.ai.codeAgent.run).toHaveBeenCalledTimes(1)

    await act(async () => {
      finishStart?.({
        success: true,
        runId: 'run-terminal',
        dir: '/tmp/run-terminal',
        agent: 'Codex'
      })
    })
  })

  it('opens a general terminal without a selected project or repository', async () => {
    useKanbanStore.setState({ activeProjectId: null })
    ;(window.electronAPI.ai.codeAgent.run as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      runId: 'general-run',
      dir: '/tmp/general-run',
      agent: 'Codex'
    })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)

    expect(await screen.findByRole('combobox', { name: 'Projeto da sessão' })).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Abrir sessão' }))

    expect(window.electronAPI.ai.codeAgent.run).toHaveBeenCalledWith(
      expect.objectContaining({ path: '', projectId: null })
    )
    const sent = (window.electronAPI.ai.codeAgent.run as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as Record<string, unknown>
    expect(typeof sent.sessionId).toBe('string')
    expect((sent.sessionId as string).length).toBeGreaterThan(0)
    expect(sent).not.toHaveProperty('convId')
    // A session always opens blank: no initial request or briefing parameters exist any more.
    expect(sent).not.toHaveProperty('task')
    expect(sent).not.toHaveProperty('blank')
  })

  it('starts a project terminal in the private workspace when no root is selected', async () => {
    ;(window.electronAPI.ai.codeAgent.run as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      runId: 'project-private-run',
      dir: '/tmp/project-private-run',
      agent: 'Codex'
    })
    const user = userEvent.setup()
    render(<FleetView projects={[{ ...projects[0], codePaths: [], activeCodePathIds: [] }]} />)

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Projeto da sessão' }),
      'p1'
    )
    await user.click(screen.getByRole('button', { name: 'Abrir sessão' }))

    expect(window.electronAPI.ai.codeAgent.run).toHaveBeenCalledWith(
      expect.objectContaining({ path: '', projectId: 'p1' })
    )
  })

  it('persists the chosen executor before starting the session', async () => {
    window.electronAPI.ai.config = {
      get: vi.fn().mockResolvedValue({ codeHarness: 'claude-code' }),
      set: vi.fn().mockResolvedValue(undefined)
    } as never
    ;(window.electronAPI.ai.codeAgent.run as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      runId: 'r',
      dir: '/tmp/r'
    })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)

    await screen.findByRole('option', { name: 'Codex' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Executor' }), 'codex')
    await user.click(screen.getByRole('button', { name: 'Abrir sessão' }))

    expect(window.electronAPI.ai.config.set).toHaveBeenCalledWith(
      expect.objectContaining({ codeHarness: 'codex' })
    )
  })

  it('shows session tabs above the workspace and keeps New session outside the scroll area', async () => {
    twoRuns()
    const { container } = render(<FleetView projects={projects} />)

    const sessions = await screen.findByRole('navigation', { name: 'Sessões' })
    const tabs = within(sessions).getByRole('group', { name: 'Sessões ativas' })
    expect(within(tabs).getByRole('button', { name: /^tarefa A/ })).toHaveAttribute(
      'aria-current',
      'true'
    )
    expect(within(tabs).getByRole('button', { name: /^tarefa B/ })).toBeInTheDocument()
    expect(within(sessions).getByRole('button', { name: 'Nova sessão' })).toBeInTheDocument()
    expect(within(tabs).queryByRole('button', { name: 'Nova sessão' })).not.toBeInTheDocument()
    expect(sessions.compareDocumentPosition(container.querySelector('main')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(screen.getAllByText(/Projeto Um/).length).toBeGreaterThan(0)
    expect(screen.getByText('Ativas · 2')).toBeInTheDocument()
    expect(screen.queryByText('3/40')).not.toBeInTheDocument()
  })

  it('distinguishes tabs with matching titles, projects and executors', async () => {
    const runs = [makeRun({ id: 'run-A' }), makeRun({ id: 'run-B' })]
    ;(window.electronAPI.ai.codeAgent.status as ReturnType<typeof vi.fn>).mockResolvedValue({
      running: true,
      runs,
      log: '',
      hint: null
    })
    render(<FleetView projects={projects} />)

    const tabs = within(await screen.findByRole('navigation', { name: 'Sessões' })).getByRole(
      'group',
      { name: 'Sessões ativas' }
    )
    const names = within(tabs)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'))
    expect(names).toHaveLength(2)
    expect(names[0]).not.toBe(names[1])
    expect(names[0]).toContain('Projeto Um')
    expect(names[0]).toContain('run-A')
  })

  it('selecting a session switches the workspace to it', async () => {
    twoRuns()
    render(<FleetView projects={projects} />)

    await userEvent.click(await screen.findByRole('button', { name: /^tarefa B/ }))
    expect(screen.getByRole('heading', { name: 'tarefa B' })).toBeInTheDocument()
  })

  it('opens the existing form from the tab strip and cancels back to a session', async () => {
    twoRuns()
    render(<FleetView projects={projects} />)

    const sessions = await screen.findByRole('navigation', { name: 'Sessões' })
    await userEvent.click(within(sessions).getByRole('button', { name: 'Nova sessão' }))
    expect(screen.getByRole('heading', { name: 'Nova sessão de código' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('heading', { name: 'tarefa A' })).toBeInTheDocument()
  })

  it('falls back to another tab when the selected session ends', async () => {
    twoRuns()
    let emitExit: ((payload: { runId: string; code: number }) => void) | undefined
    window.electronAPI.ai.codeAgent.onExit = vi.fn((callback) => {
      emitExit = callback
      return vi.fn()
    }) as never
    render(<FleetView projects={projects} />)

    await userEvent.click(await screen.findByRole('button', { name: /^tarefa B/ }))
    const remaining = makeRun({ id: 'run-A', task: 'tarefa A' })
    ;(window.electronAPI.ai.codeAgent.status as ReturnType<typeof vi.fn>).mockResolvedValue({
      running: true,
      runs: [remaining],
      log: '',
      hint: null
    })
    act(() => emitExit?.({ runId: 'run-B', code: 0 }))

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'tarefa A' })).toBeInTheDocument()
    )
    expect(screen.queryByRole('button', { name: /^tarefa B/ })).not.toBeInTheDocument()
  })

  it('hides step counts while retaining token usage for an unlimited agent', async () => {
    oneRun({ progress: { step: 15, maxSteps: 0, promptTokens: 100, completionTokens: 20 } })
    render(<FleetView projects={projects} />)

    const inspector = await screen.findByRole('complementary', { name: 'Inspetor' })
    expect(within(inspector).getByText('Tokens')).toBeInTheDocument()
    expect(screen.queryByText('15')).not.toBeInTheDocument()
    expect(screen.queryByText('15/0')).not.toBeInTheDocument()
    expect(screen.queryByText(/passo 15/)).not.toBeInTheDocument()
  })

  it('the inspector shows only the context, without activity or changes tabs', async () => {
    oneRun({ harness: 'codex', codeRoot: '/home/user/projeto-um', worktreeDir: '/tmp/run-1' })
    render(<FleetView projects={projects} />)

    const inspector = await screen.findByRole('complementary', { name: 'Inspetor' })
    expect(within(inspector).getByRole('heading', { name: 'Contexto' })).toBeInTheDocument()
    expect(within(inspector).queryByRole('tab')).not.toBeInTheDocument()
    expect(within(inspector).getByText('Tokens')).toBeInTheDocument()
    expect(screen.getByText('/tmp/run-1')).toBeInTheDocument()
    expect(within(inspector).getByText('gpt-4')).toBeInTheDocument()
    expect(window.electronAPI.ai.codeAgent.terminalInput).not.toHaveBeenCalled()
  })

  it('"Parar" stops the code agent', async () => {
    oneRun()
    render(<FleetView projects={projects} />)

    await userEvent.click(await screen.findByRole('button', { name: /Parar agente/ }))

    expect(window.electronAPI.ai.codeAgent.stop).toHaveBeenCalledWith('run-1')
  })

  it('does not offer to stop an interactive terminal from the renderer', async () => {
    oneRun({ interactive: true })
    render(<FleetView projects={projects} />)

    await screen.findByRole('heading', { name: 'Corrigir bug no login' })
    expect(screen.queryByRole('button', { name: /Parar agente/ })).not.toBeInTheDocument()
  })

  it('flags a session that needs the user and lets them approve it', async () => {
    oneRun({
      approvals: [
        { id: 'approval-1', name: 'escrever_arquivo', args: {}, resumo: 'Editar o cronômetro' }
      ]
    })
    render(<FleetView projects={projects} />)

    expect(await screen.findByText('Aguardando sua aprovação (1)')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Corrigir bug no login — Precisa de você/ })
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Aprovar' }))

    expect(window.electronAPI.ai.codeAgent.approve).toHaveBeenCalledWith('approval-1', true)
  })

  describe('servidores de Remote Control', () => {
    function server(overrides: Partial<RcServerView> = {}): RcServerView {
      return {
        projectId: 'p-sagyou',
        name: 'Sagyou',
        enabled: true,
        autostart: true,
        state: 'running',
        confirmed: true,
        error: null,
        ...overrides
      }
    }

    function withServers(servers: RcServerView[]): void {
      ;(window.electronAPI.rcServers.list as ReturnType<typeof vi.fn>).mockResolvedValue({
        supported: true,
        servers
      })
    }

    it('mostra a aba "Servidor: Sagyou" com o servidor rodando e Desligar chama stop', async () => {
      withServers([server()])
      render(<FleetView projects={projects} />)

      const tabs = within(await screen.findByRole('navigation', { name: 'Sessões' })).getByRole(
        'group',
        { name: 'Sessões ativas' }
      )
      // A server tab opens by a click, never on its own.
      await userEvent.click(
        await within(tabs).findByRole('button', { name: /^Servidor: Sagyou — / })
      )
      expect(await screen.findByRole('heading', { name: 'Servidor: Sagyou' })).toBeInTheDocument()
      expect(screen.getByTestId('server-terminal')).toHaveTextContent('server:p-sagyou')
      expect(screen.queryByRole('complementary', { name: 'Inspetor' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Desligar' }))
      expect(window.electronAPI.rcServers.stop).toHaveBeenCalledWith('p-sagyou')
    })

    it('só com um servidor rodando, o Fleet abre em Nova sessão', async () => {
      withServers([server()])
      render(<FleetView projects={projects} />)

      expect(
        await screen.findByRole('button', { name: /^Servidor: Sagyou — / })
      ).not.toHaveAttribute('aria-current', 'true')
      expect(screen.getByRole('combobox', { name: 'Projeto da sessão' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Servidor: Sagyou' })).not.toBeInTheDocument()
      expect(screen.queryByTestId('server-terminal')).not.toBeInTheDocument()
    })

    it('servidor parado ou de fora do Sagyou não ganha aba', async () => {
      withServers([
        server({ projectId: 'a', name: 'Parado', state: 'stopped' }),
        server({ projectId: 'b', name: 'Fora', state: 'external' })
      ])
      render(<FleetView projects={projects} />)

      expect(await screen.findByText('Nenhum agente ativo')).toBeInTheDocument()
      await waitFor(() => expect(window.electronAPI.rcServers.list).toHaveBeenCalled())
      expect(screen.getByText('Ativas · 0')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Servidor:/ })).not.toBeInTheDocument()
    })

    it('em needs-confirm a aba pede atenção e mostra a dica da 1ª vez', async () => {
      withServers([server({ state: 'needs-confirm', confirmed: false })])
      render(<FleetView projects={projects} />)

      await userEvent.click(
        await screen.findByRole('button', { name: /^Servidor: Sagyou — Precisa de você/ })
      )
      expect(
        await screen.findByText(
          'Responda às perguntas do Claude no Fleet. Depois disso, o celular também liga este servidor.'
        )
      ).toBeInTheDocument()
    })

    it('abre na aba do servidor ligado nas Configurações', async () => {
      oneRun()
      withServers([server({ state: 'starting' })])
      retainFleetSelection('server:p-sagyou')
      try {
        render(<FleetView projects={projects} retainThread />)

        expect(await screen.findByRole('button', { name: /^Servidor: Sagyou — / })).toHaveAttribute(
          'aria-current',
          'true'
        )
        expect(screen.getByRole('heading', { name: 'Servidor: Sagyou' })).toBeInTheDocument()
      } finally {
        retainFleetSelection(null)
      }
    })
  })
})

describe('FleetView plain terminals', () => {
  const shell = { id: 'shell:a', number: 1, folder: 'ana', startedAt: 1 }

  const listed = (): void => {
    vi.mocked(window.electronAPI.terminals.list).mockResolvedValue([shell])
  }

  beforeEach(() => retainFleetSelection(null))

  it('shows the terminals already open and selects one when there is no agent session', async () => {
    listed()
    render(<FleetView projects={projects} />)
    expect(await screen.findByRole('button', { name: /^Terminal 1 / })).toHaveAttribute(
      'aria-current',
      'true'
    )
    expect(screen.getByText('Ativas · 1')).toBeInTheDocument()
    expect(screen.getByTestId('server-terminal')).toHaveTextContent('shell:a')
  })

  it('opens a terminal and lands on its tab', async () => {
    vi.mocked(window.electronAPI.terminals.open).mockResolvedValue({
      success: true,
      terminal: shell
    })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await user.click(await screen.findByRole('button', { name: 'Terminal' }))
    await user.click(screen.getByRole('button', { name: 'Abrir terminal' }))

    expect(window.electronAPI.terminals.open).toHaveBeenCalledWith({
      projectId: null,
      rootPath: ''
    })
    expect(await screen.findByTestId('server-terminal')).toHaveTextContent('shell:a')
    expect(window.electronAPI.ai.codeAgent.run).not.toHaveBeenCalled()
  })

  it('says why a terminal did not open', async () => {
    vi.mocked(window.electronAPI.terminals.open).mockResolvedValue({
      success: false,
      error: 'Essa pasta não existe neste PC.'
    })
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await user.click(await screen.findByRole('button', { name: 'Terminal' }))
    await user.click(screen.getByRole('button', { name: 'Abrir terminal' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Essa pasta não existe neste PC.')
  })

  it('asks before closing a terminal', async () => {
    listed()
    const user = userEvent.setup()
    render(<FleetView projects={projects} />)
    await user.click(await screen.findByRole('button', { name: 'Fechar Terminal 1' }))
    expect(screen.getByText('Fechar este terminal?')).toBeInTheDocument()
    expect(screen.getByText('O que estiver rodando nele será encerrado.')).toBeInTheDocument()
    expect(window.electronAPI.terminals.close).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(window.electronAPI.terminals.close).toHaveBeenCalledWith('shell:a')
  })
})
