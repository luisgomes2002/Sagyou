import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar } from '../../components/layout/Sidebar'
import { SidebarRail } from '../../components/ai/fleet/LayoutControls'
import { useFleetLayout } from '../../components/ai/fleet/fleetLayout'

const noop = vi.fn()
const sidebar = (onHide?: () => void): React.JSX.Element => (
  <Sidebar
    projects={[]}
    activeProjectId={null}
    activeView="ai"
    onSelectProject={noop}
    onChangeView={noop}
    onOpenSearch={noop}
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
    enabledFeatures={[]}
    onHide={onHide}
  />
)

beforeEach(() => {
  useFleetLayout.setState({
    hidden: { sidebar: true, tabs: false, details: false },
    showingSession: true
  })
})

describe('fechar a barra lateral', () => {
  it('tem o botão na própria barra, só quando pode ser fechada', async () => {
    const onHide = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(sidebar(onHide))
    await user.click(screen.getByRole('button', { name: 'Esconder barra lateral' }))
    expect(onHide).toHaveBeenCalledOnce()
    rerender(sidebar())
    expect(screen.queryByRole('button', { name: 'Esconder barra lateral' })).toBeNull()
  })

  it('escondida, deixa um botão na borda para voltar', async () => {
    const user = userEvent.setup()
    render(<SidebarRail view="ai" />)
    await user.click(screen.getByRole('button', { name: 'Mostrar barra lateral' }))
    expect(useFleetLayout.getState().hidden.sidebar).toBe(false)
    expect(screen.queryByRole('button', { name: 'Mostrar barra lateral' })).toBeNull()
  })

  it('não há borda em outras telas nem com tudo escondido', () => {
    const { rerender } = render(<SidebarRail view="board" />)
    expect(screen.queryByRole('button')).toBeNull()
    useFleetLayout.setState({ hidden: { sidebar: true, tabs: true, details: true } })
    rerender(<SidebarRail view="ai" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
