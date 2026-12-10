import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NewSessionPanel, type Harness } from '../../components/ai/fleet/NewSessionPanel'
import type { Project } from '@sagyou/core/types'

const projects = [
  { id: 'empty', name: 'Sem código', codePaths: [], activeCodePathIds: [] },
  {
    id: 'rooted',
    name: 'Com código',
    codePaths: [{ id: 'root', path: '/code/project', label: 'Código' }],
    activeCodePathIds: ['root']
  }
] as Project[]

const harnesses = [
  {
    id: 'codex',
    label: 'Codex',
    installed: true,
    capabilities: {
      createSession: 'available',
      interactiveTerminal: 'available',
      mcp: 'available'
    }
  }
] as Harness[]

describe('NewSessionPanel', () => {
  it('opens a project session without a code root', async () => {
    const onStart = vi.fn()
    const user = userEvent.setup()
    render(
      <NewSessionPanel
        projects={projects}
        harnesses={harnesses}
        starting={false}
        error=""
        onStart={onStart}
        onOpenTerminal={vi.fn()}
      />
    )

    await user.selectOptions(screen.getByRole('combobox', { name: 'Projeto da sessão' }), 'empty')
    expect(
      screen.getByText(
        'Sem pasta de código: o agente usará um espaço privado. O MCP continuará vinculado a este projeto.'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir sessão' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Abrir sessão' }))
    expect(onStart).toHaveBeenCalledWith({
      projectId: 'empty',
      rootPath: '',
      harnessId: ''
    })
  })

  it('keeps the active root selected and allows an explicit private session', async () => {
    const onStart = vi.fn()
    const user = userEvent.setup()
    render(
      <NewSessionPanel
        projects={projects}
        harnesses={harnesses}
        starting={false}
        error=""
        onStart={onStart}
        onOpenTerminal={vi.fn()}
      />
    )

    await user.selectOptions(screen.getByRole('combobox', { name: 'Projeto da sessão' }), 'rooted')
    expect(screen.getByRole('combobox', { name: 'Pasta de código' })).toHaveValue('/code/project')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Pasta de código' }), '')
    await user.click(screen.getByRole('button', { name: 'Abrir sessão' }))
    expect(onStart).toHaveBeenCalledWith({
      projectId: 'rooted',
      rootPath: '',
      harnessId: ''
    })
  })

  it('offers a plain terminal that starts at home or in an active code folder', async () => {
    const onStart = vi.fn()
    const onOpenTerminal = vi.fn()
    const user = userEvent.setup()
    const withArchived = [
      ...projects,
      {
        id: 'old',
        name: 'Arquivado',
        archivedAt: '2026-01-01',
        codePaths: [{ id: 'o', path: '/code/old' }],
        activeCodePathIds: ['o']
      },
      {
        id: 'off',
        name: 'Desmarcado',
        codePaths: [{ id: 'x', path: '/code/off' }],
        activeCodePathIds: []
      }
    ] as Project[]
    render(
      <NewSessionPanel
        projects={withArchived}
        harnesses={harnesses}
        starting={false}
        error=""
        onStart={onStart}
        onOpenTerminal={onOpenTerminal}
      />
    )
    expect(screen.getByRole('button', { name: 'Agente' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Terminal' }))

    expect(
      screen.getByText(
        'Um terminal comum deste PC. O que você rodar vale direto nos seus arquivos.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Executor' })).toBeNull()
    expect(screen.queryByText(/worktree isolado/)).toBeNull()
    const start = screen.getByRole('combobox', { name: 'Começar em' })
    expect([...start.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Minha pasta de usuário',
      'Com código — Código'
    ])

    await user.click(screen.getByRole('button', { name: 'Abrir terminal' }))
    expect(onOpenTerminal).toHaveBeenLastCalledWith({ projectId: null, rootPath: '' })
    await user.selectOptions(start, 'Com código — Código')
    await user.click(screen.getByRole('button', { name: 'Abrir terminal' }))
    expect(onOpenTerminal).toHaveBeenLastCalledWith({
      projectId: 'rooted',
      rootPath: '/code/project'
    })
    expect(onStart).not.toHaveBeenCalled()
  })
})
