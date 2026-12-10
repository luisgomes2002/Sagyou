import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Project } from '@sagyou/core/types'
import { FleetView } from '../../components/ai/FleetView'
import { useFleetLayout } from '../../components/ai/fleet/fleetLayout'
import { retainFleetSelection, retainSplits } from '../../components/ai/fleet/fleetSelection'

vi.mock('../../components/ai/AgentTerminal', () => ({
  AgentTerminal: ({ runId }: { runId?: string }) => (
    <textarea data-testid="terminal" aria-label={runId} />
  ),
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
let close: ReturnType<typeof vi.fn>
let emitShells: (list: ReturnType<typeof shell>[]) => void

function setup({ runs = [run], shells = [shell(1)] } = {}): void {
  const off = (): ReturnType<typeof vi.fn> => vi.fn(() => vi.fn())
  open = vi.fn().mockResolvedValue({ success: true, terminal: shell(9) })
  close = vi.fn().mockResolvedValue({ success: true })
  window.electronAPI ??= {} as never
  window.electronAPI.desktop = {
    getPrefs: vi.fn().mockResolvedValue({ fleetHidden: NONE }),
    setPrefs: vi.fn().mockResolvedValue({})
  } as never
  window.electronAPI.rcServers = undefined as never
  window.electronAPI.terminals = {
    list: vi.fn().mockResolvedValue(shells),
    open,
    close,
    onChanged: vi.fn((listener) => {
      emitShells = listener
      return vi.fn()
    })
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

const tab = (title: string): HTMLElement =>
  within(screen.getByRole('navigation', { name: 'Sessões' })).getByRole('button', {
    name: new RegExp(`^${title} `)
  })
const pane = (name: string): HTMLElement => screen.getByRole('group', { name: `Painel ${name}` })
const panes = (): number => screen.queryAllByRole('group', { name: /^Painel / }).length
const focused = (id: string): string | null =>
  screen.getByRole('textbox', { name: id }).getAttribute('data-focused')
const press = (init: Parameters<typeof fireEvent.keyDown>[1]): void => {
  act(() => {
    fireEvent.keyDown(window, init)
  })
}

const data = { setData: vi.fn(), getData: vi.fn(), effectAllowed: '', dropEffect: '' }

/** Drags `source` and lets it go over the terminal area, at a point of a 1000×800 box. */
function drag(source: HTMLElement, x: number, y: number): void {
  fireEvent.dragStart(source, { dataTransfer: data })
  const area = screen.getByTestId('drop-area')
  area.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect
  for (const type of ['dragOver', 'drop'] as const) {
    const event = createEvent[type](area, { dataTransfer: data })
    Object.defineProperties(event, { clientX: { value: x }, clientY: { value: y } })
    fireEvent(area, event)
  }
}

async function onScreen(): Promise<void> {
  render(<FleetView projects={projects} />)
  await screen.findByRole('textbox', { name: 'run-1' })
  await screen.findByRole('button', { name: /^Terminal 1 / })
}

/** The run on screen, with Terminal 1 dragged to its right. */
async function sideBySide(): Promise<void> {
  await onScreen()
  drag(tab('Terminal 1'), 990, 400)
}

beforeEach(() => {
  retainFleetSelection(null)
  retainSplits([])
  useFleetLayout.setState({ hidden: NONE, tiling: false, showingSession: false, waiting: 0 })
  setup()
})

describe('abas', () => {
  it('só há o +, sem botões de layout', async () => {
    await onScreen()
    const names = within(screen.getByRole('navigation', { name: 'Sessões' }))
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? '')
    expect(names.filter((name) => !name.includes(' — '))).toEqual([
      'Fechar Terminal 1',
      'Nova sessão'
    ])
    expect(screen.getByRole('button', { name: 'Nova sessão' })).toHaveTextContent('+')
  })

  it('o × da aba fecha o terminal, perguntando antes', async () => {
    const user = userEvent.setup()
    await onScreen()
    await user.click(screen.getByRole('button', { name: 'Fechar Terminal 1' }))
    expect(screen.getByText('Fechar este terminal?')).toBeInTheDocument()
    expect(close).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(close).toHaveBeenCalledWith('shell:1')
  })
})

describe('lado a lado arrastando', () => {
  it('nada se divide sozinho', async () => {
    await onScreen()
    expect(panes()).toBe(0)
    expect(screen.getAllByTestId('terminal')).toHaveLength(1)
  })

  it('arrastar uma aba para um lado divide a tela ali', async () => {
    await sideBySide()
    expect(panes()).toBe(2)
    expect(pane('Corrigir bug').style.left).toBe('0%')
    expect(pane('Terminal 1').style.left).toBe('50%')
    expect(focused('shell:1')).toBe('true')
  })

  it('para baixo, empilha', async () => {
    await onScreen()
    drag(tab('Terminal 1'), 500, 790)
    expect(pane('Terminal 1').style.top).toBe('50%')
    expect(pane('Terminal 1').style.width).toBe('100%')
  })

  it('o inspetor segue o painel de agente ativo, e a aprovação fica no painel dela', async () => {
    setup({
      runs: [{ ...run, approvals: [{ id: 'a1', name: 'delete_task', resumo: 'Apagar X' }] }]
    })
    const user = userEvent.setup()
    await sideBySide()
    expect(screen.queryByRole('complementary', { name: 'Inspetor' })).toBeNull()
    expect(within(pane('Corrigir bug')).getByText(/Apagar X/)).toBeInTheDocument()
    await user.click(screen.getByRole('textbox', { name: 'run-1' }))
    expect(screen.getByRole('complementary', { name: 'Inspetor' })).toBeInTheDocument()
  })

  it('arrastar o título do painel de volta para as abas desfaz a divisão', async () => {
    await sideBySide()
    const title = within(pane('Terminal 1')).getByText('Terminal 1')
    fireEvent.dragStart(title.parentElement!, { dataTransfer: data })
    // Not at once: covering the title while its drag starts would cancel it.
    expect(screen.queryByTestId('drop-area')).toBeNull()
    expect(await screen.findByTestId('drop-area')).toBeInTheDocument()
    fireEvent.drop(screen.getByRole('navigation', { name: 'Sessões' }), { dataTransfer: data })
    expect(panes()).toBe(0)
    expect(close).not.toHaveBeenCalled()
  })

  it('escolher uma aba de fora mostra só ela; voltar a uma de dentro traz a divisão', async () => {
    setup({ shells: [shell(1), shell(2)] })
    const user = userEvent.setup()
    await sideBySide()
    await user.click(tab('Terminal 2'))
    expect(panes()).toBe(0)
    await user.click(tab('Corrigir bug'))
    expect(panes()).toBe(2)
  })

  it('Alt+setas, Ctrl+Shift+M e Ctrl+Shift+Enter', async () => {
    await sideBySide()
    press({ key: 'ArrowLeft', altKey: true })
    expect(focused('run-1')).toBe('true')
    press({ code: 'KeyM', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(1)
    press({ code: 'KeyM', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(2)
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true })
    })
    expect(open).toHaveBeenCalledWith({ projectId: null, rootPath: '' })
    expect(panes()).toBe(3)
  })

  it('marca o painel ativo sem roxo', async () => {
    await sideBySide()
    expect(pane('Terminal 1').innerHTML).not.toMatch(/a080f0|7c3aed/)
  })

  it('com tudo escondido os títulos somem', async () => {
    await sideBySide()
    press({ code: 'KeyF', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(2)
    expect(within(pane('Terminal 1')).queryByText('Terminal 1')).toBeNull()
    expect(screen.getByRole('button', { name: 'Mostrar barras' })).toBeInTheDocument()
  })

  it('com seis painéis, Ctrl+Shift+Enter avisa e não abre o sétimo', async () => {
    let next = 10
    open.mockImplementation(async () => ({ success: true, terminal: shell(next++) }))
    await sideBySide()
    for (let i = 0; i < 5; i++) {
      await act(async () => {
        fireEvent.keyDown(window, { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true })
      })
    }
    expect(panes()).toBe(6)
    expect(open).toHaveBeenCalledTimes(4)
    expect(screen.getByRole('alert')).toHaveTextContent('No máximo 6 painéis.')
  })

  it('ampliado, um cartão de outro painel desfaz a ampliação', async () => {
    setup({
      runs: [
        run,
        {
          ...run,
          id: 'run-2',
          task: 'Outra',
          approvals: [{ id: 'a1', name: 'delete_task', resumo: 'Apagar X' }]
        }
      ]
    })
    const user = userEvent.setup()
    await sideBySide()
    drag(tab('Outra'), 500, 790)
    await user.click(screen.getByRole('textbox', { name: 'shell:1' }))
    press({ code: 'KeyM', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(3)
    expect(within(pane('Outra')).getByText(/Apagar X/)).toBeInTheDocument()
  })

  it('Ctrl+Shift+W pede para fechar o terminal comum ativo, e não uma sessão de agente', async () => {
    const user = userEvent.setup()
    await sideBySide()
    await user.click(screen.getByRole('textbox', { name: 'run-1' }))
    press({ code: 'KeyW', ctrlKey: true, shiftKey: true })
    expect(screen.queryByText('Fechar este terminal?')).toBeNull()
    await user.click(screen.getByRole('textbox', { name: 'shell:1' }))
    press({ code: 'KeyW', ctrlKey: true, shiftKey: true })
    expect(screen.getByText('Fechar este terminal?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(close).toHaveBeenCalledWith('shell:1')
  })
})

describe('várias divisões ao mesmo tempo', () => {
  const user = (): ReturnType<typeof userEvent.setup> => userEvent.setup()
  const names = (): (string | null)[] =>
    screen.queryAllByRole('group', { name: /^Painel / }).map((el) => el.getAttribute('aria-label'))
  const end = (...left: number[]): void => act(() => emitShells(left.map(shell)))

  /** A: the run with Terminal 1. B: Terminal 2 with Terminal 3, on screen. */
  async function twoSplits(retain = false): Promise<ReturnType<typeof render>> {
    setup({ shells: [shell(1), shell(2), shell(3)] })
    const view = render(<FleetView projects={projects} retainThread={retain} />)
    await screen.findByRole('textbox', { name: 'run-1' })
    await screen.findByRole('button', { name: /^Terminal 3 / })
    drag(tab('Terminal 1'), 990, 400)
    await user().click(tab('Terminal 2'))
    drag(tab('Terminal 3'), 990, 400)
    return view
  }

  const A = ['Painel Corrigir bug', 'Painel Terminal 1']
  const B = ['Painel Terminal 2', 'Painel Terminal 3']

  it('dividir outra sessão não desfaz a primeira', async () => {
    await twoSplits()
    expect(names()).toEqual(B)
    await user().click(tab('Corrigir bug'))
    expect(names()).toEqual(A)
  })

  it('encerrar um painel de B deixa a tela no que sobrou, sem mexer em A', async () => {
    await twoSplits()
    end(1, 2)
    expect(panes()).toBe(0)
    expect(screen.getByRole('textbox', { name: 'shell:2' })).toBeInTheDocument()
    await user().click(tab('Corrigir bug'))
    expect(names()).toEqual(A)
  })

  it('soltar um painel nas abas o tira só da divisão dele', async () => {
    await twoSplits()
    const title = within(pane('Terminal 3')).getByText('Terminal 3')
    fireEvent.dragStart(title.parentElement!, { dataTransfer: data })
    await screen.findByTestId('drop-area')
    fireEvent.drop(screen.getByRole('navigation', { name: 'Sessões' }), { dataTransfer: data })
    expect(panes()).toBe(0)
    expect(tab('Terminal 2')).toHaveAttribute('aria-current', 'true')
    await user().click(tab('Corrigir bug'))
    expect(names()).toEqual(A)
  })

  it('soltar nas abas uma aba de outra divisão não muda nada', async () => {
    await twoSplits()
    fireEvent.dragStart(tab('Terminal 1'), { dataTransfer: data })
    fireEvent.drop(screen.getByRole('navigation', { name: 'Sessões' }), { dataTransfer: data })
    expect(names()).toEqual(B)
    await user().click(tab('Corrigir bug'))
    expect(names()).toEqual(A)
  })

  it('sair da tela e voltar mantém as duas, sem podar antes de o main responder', async () => {
    const view = await twoSplits(true)
    view.unmount()
    render(<FleetView projects={projects} retainThread />)
    await screen.findByRole('textbox', { name: 'shell:3' })
    expect(names()).toEqual(B)
    await user().click(tab('Corrigir bug'))
    expect(names()).toEqual(A)
  })

  it('abrir um terminal antes de o main listar os agentes não desfaz divisão', async () => {
    const view = await twoSplits(true)
    view.unmount()
    let answer!: (value: unknown) => void
    window.electronAPI.ai.codeAgent.status = vi.fn(
      () => new Promise((done) => (answer = done))
    ) as never
    render(<FleetView projects={projects} retainThread />)
    await screen.findByRole('textbox', { name: 'shell:3' })
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true })
    })
    await act(async () => answer({ running: true, runs: [run], log: '', hint: null }))
    await screen.findByRole('button', { name: /^Corrigir bug / })
    await user().click(tab('Corrigir bug'))
    expect(names()).toEqual(A)
  })

  it('o aviso de uma divisão não aparece na outra', async () => {
    await twoSplits()
    open.mockResolvedValue({ success: false, error: 'Falhou ao abrir' })
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true })
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou ao abrir')
    await user().click(tab('Corrigir bug'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('o terminal pedido em A entra em A mesmo se a tela já está em B', async () => {
    await twoSplits()
    await user().click(tab('Corrigir bug'))
    let resolve!: (value: unknown) => void
    open.mockReturnValue(new Promise((done) => (resolve = done)))
    press({ key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true })
    await user().click(tab('Terminal 2'))
    await act(async () => resolve({ success: true, terminal: shell(9) }))
    expect(names()).toHaveLength(3)
    expect(names()).toContain('Painel Terminal 9')
    expect(names()).toContain('Painel Corrigir bug')
    await user().click(tab('Terminal 2'))
    expect(names()).toEqual(B)
  })

  it('trocar de divisão desfaz a ampliação', async () => {
    await twoSplits()
    await user().click(tab('Corrigir bug'))
    press({ code: 'KeyM', ctrlKey: true, shiftKey: true })
    expect(panes()).toBe(1)
    await user().click(tab('Terminal 2'))
    expect(panes()).toBe(2)
    await user().click(tab('Corrigir bug'))
    expect(panes()).toBe(2)
  })
})

describe('trocar de sessão pelo teclado', () => {
  const current = (title: string): void =>
    expect(tab(title)).toHaveAttribute('aria-current', 'true')

  it('Alt+número vai à aba nessa posição; sem aba, nada muda', async () => {
    await onScreen()
    press({ code: 'Digit2', altKey: true })
    current('Terminal 1')
    expect(focused('shell:1')).toBe('true')
    press({ code: 'Digit9', altKey: true })
    current('Terminal 1')
  })

  it('Ctrl+Tab dá a volta, e AltGr não troca', async () => {
    await onScreen()
    press({ code: 'Tab', ctrlKey: true })
    current('Terminal 1')
    press({ code: 'Tab', ctrlKey: true })
    current('Corrigir bug')
    press({ code: 'Digit2', altKey: true, ctrlKey: true })
    current('Corrigir bug')
  })

  it('numa divisão, segue a ordem agrupada e ativa o painel', async () => {
    setup({ shells: [shell(1), shell(2)] })
    await onScreen()
    drag(tab('Terminal 2'), 990, 400)
    // Shown as: [run, Terminal 2], Terminal 1.
    press({ code: 'Digit3', altKey: true })
    expect(panes()).toBe(0)
    current('Terminal 1')
    press({ code: 'Digit2', altKey: true })
    expect(panes()).toBe(2)
    expect(focused('shell:2')).toBe('true')
  })
})
