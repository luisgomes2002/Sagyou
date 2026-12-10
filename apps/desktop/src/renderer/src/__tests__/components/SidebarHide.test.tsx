import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Project } from '@sagyou/core/types'
import { Sidebar } from '../../components/layout/Sidebar'
import { sidebarMode, useFleetLayout } from '../../components/ai/fleet/fleetLayout'

const noop = vi.fn()
const projects = [
  { id: 'p1', name: 'Sagyou', color: '#ff0000', order: 0 },
  { id: 'p2', name: 'Murasaki', color: '#00ff00', order: 1 },
  { id: 'p3', name: 'Velho', color: '#0000ff', order: 2, archivedAt: '2026-01-01' }
] as unknown as Project[]

const handlers = {
  onSelectProject: vi.fn(),
  onChangeView: vi.fn(),
  onOpenSearch: vi.fn(),
  onToggleCollapse: vi.fn()
}

const sidebar = (collapsed: boolean): React.JSX.Element => (
  <Sidebar
    projects={projects}
    activeProjectId="p1"
    activeView="board"
    onNewProject={noop}
    onEditProject={noop}
    onMoveProject={noop}
    onDeleteProject={noop}
    onArchiveProject={noop}
    onUnarchiveProject={noop}
    onExportBackup={noop}
    onImportBackup={noop}
    onOpenBackupFolder={noop}
    onImportAI={noop}
    onExportExcel={noop}
    enabledFeatures={['kanban', 'habits', 'ai']}
    codeAgentRunCount={2}
    collapsed={collapsed}
    {...handlers}
  />
)

beforeEach(() => vi.clearAllMocks())

describe('barra lateral recolhível', () => {
  it('o botão fica no rodapé e recolhe', async () => {
    const user = userEvent.setup()
    render(sidebar(false))
    const buttons = screen.getAllByRole('button')
    const toggle = screen.getByRole('button', { name: 'Recolher barra lateral' })
    expect(buttons[buttons.length - 1]).toBe(toggle)
    await user.click(toggle)
    expect(handlers.onToggleCollapse).toHaveBeenCalledOnce()
  })

  it('recolhida, mostra os ícones das telas e as cores dos projetos, e navega', async () => {
    const user = userEvent.setup()
    render(sidebar(true))
    expect(screen.queryByText('Murasaki')).toBeNull()
    for (const name of ['Início', 'Board', 'Hábitos', 'Sessões de código', 'Configurações'])
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    // Only the features turned on, and no archived project.
    expect(screen.queryByRole('button', { name: 'Financeiro' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Velho' })).toBeNull()

    const dot = screen.getByRole('button', { name: 'Murasaki' }).firstElementChild as HTMLElement
    expect(dot.style.backgroundColor).toBe('rgb(0, 255, 0)')
    expect(screen.getByRole('button', { name: 'Sagyou' })).toHaveAttribute('aria-current', 'true')

    await user.click(screen.getByRole('button', { name: 'Murasaki' }))
    expect(handlers.onSelectProject).toHaveBeenCalledWith('p2')
    await user.click(screen.getByRole('button', { name: 'Hábitos' }))
    expect(handlers.onChangeView).toHaveBeenCalledWith('habits')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(handlers.onOpenSearch).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Expandir barra lateral' }))
    expect(handlers.onToggleCollapse).toHaveBeenCalled()
  })

  it('recolhida vale em todas as telas; só o Ctrl+Shift+F a tira de vez', () => {
    const icons = { sidebar: true, tabs: false, details: false }
    const all = { sidebar: true, tabs: true, details: true }
    expect(sidebarMode({ hidden: icons, showingSession: false }, 'board')).toBe('icons')
    expect(sidebarMode({ hidden: icons, showingSession: true }, 'ai')).toBe('icons')
    expect(sidebarMode({ hidden: all, showingSession: true }, 'ai')).toBe('none')
    expect(sidebarMode({ hidden: all, showingSession: false }, 'board')).toBe('icons')
    expect(sidebarMode({ hidden: { ...icons, sidebar: false }, showingSession: true }, 'ai')).toBe(
      'full'
    )
  })

  it('voltar do Ctrl+Shift+F devolve o que estava, inclusive a barra recolhida', () => {
    window.electronAPI ??= {} as never
    window.electronAPI.desktop = { setPrefs: vi.fn().mockResolvedValue({}) } as never
    useFleetLayout.setState({
      hidden: { sidebar: true, tabs: false, details: false },
      showingSession: true
    })
    useFleetLayout.getState().toggleAll()
    expect(useFleetLayout.getState().hidden).toEqual({ sidebar: true, tabs: true, details: true })
    useFleetLayout.getState().toggleAll()
    expect(useFleetLayout.getState().hidden).toEqual({
      sidebar: true,
      tabs: false,
      details: false
    })
  })

  it('sair das sessões com tudo escondido devolve a barra como estava fora delas', () => {
    window.electronAPI.desktop = { setPrefs: vi.fn().mockResolvedValue({}) } as never
    useFleetLayout.setState({
      hidden: { sidebar: false, tabs: false, details: false },
      showingSession: true
    })
    useFleetLayout.getState().toggleAll()
    const away = { ...useFleetLayout.getState(), showingSession: false }
    expect(sidebarMode(away, 'board')).toBe('full')
  })
})

