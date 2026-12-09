import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/ElectronStorage', () => {
  return {
    ElectronStorage: vi.fn(function ElectronStorage(this: Record<string, unknown>) {
      this.load = vi.fn().mockResolvedValue({})
      this.save = vi.fn().mockResolvedValue(undefined)
    })
  }
})

import { NoteLinksDrawer } from '../../components/NoteLinksDrawer'
import { useKanbanStore } from '../../store/kanban'
import type { Goal, Project, StickyNote, Task } from '@sagyou/core/types'

const now = '2026-12-09T10:00:00.000Z'

const project = (id: string, extra: Partial<Project> = {}): Project => ({
  id,
  name: `Projeto ${id}`,
  color: '#7c3aed',
  columns: [
    { id: `${id}-todo`, name: 'Backlog', order: 0 },
    { id: `${id}-done`, name: 'Done', order: 1 }
  ],
  createdAt: now,
  updatedAt: now,
  ...extra
})

const task = (id: string, projectId: string, done = false): Task => ({
  id,
  projectId,
  columnId: done ? `${projectId}-done` : `${projectId}-todo`,
  title: `Tarefa ${id}`,
  priority: 'medium',
  tags: [],
  order: 0,
  createdAt: now,
  updatedAt: now
})

const note = (id: string, content: string, extra: Partial<StickyNote> = {}): StickyNote => ({
  id,
  projectId: 'a',
  content,
  color: '#fef08a',
  x: 0,
  y: 0,
  width: 200,
  height: 150,
  createdAt: now,
  updatedAt: now,
  ...extra
})

const goal = (id: string): Goal => ({
  id,
  title: `Meta ${id}`,
  entries: [],
  target: 10,
  unit: 'km',
  color: '#46d478',
  createdAt: now,
  updatedAt: now
})

function seed(): void {
  useKanbanStore.setState({
    projects: [project('a'), project('arquivado', { archivedAt: now })],
    tasks: [
      task('aberta', 'a'),
      task('feita', 'a', true),
      task('de-arquivado', 'arquivado'),
      task('outra', 'a')
    ],
    notes: [
      note('self', 'Esta nota'),
      note('outra', 'Outra nota'),
      note('concluida', 'Nota pronta', { completedAt: now }),
      note('texto', 'Bloco de texto', { type: 'text' }),
      note('ja', 'Nota já ligada')
    ],
    goals: [goal('g1'), goal('g2')]
  })
}

type Harness = { onChange: ReturnType<typeof vi.fn>; onOpenChange: ReturnType<typeof vi.fn> }

function renderDrawer(props: Partial<React.ComponentProps<typeof NoteLinksDrawer>> = {}): Harness {
  const onChange = vi.fn()
  const onOpenChange = vi.fn()
  render(
    <NoteLinksDrawer
      noteId="self"
      taskIds={[]}
      connections={[]}
      goalIds={[]}
      onChange={onChange}
      open
      onOpenChange={onOpenChange}
      {...props}
    />
  )
  return { onChange, onOpenChange }
}

describe('NoteLinksDrawer', () => {
  beforeEach(seed)

  it('recolhida, mostra só a faixa com o botão Conexões e o total de vínculos', async () => {
    const onOpenChange = vi.fn()
    render(
      <NoteLinksDrawer
        noteId="self"
        taskIds={['aberta']}
        connections={['ja']}
        goalIds={['g1']}
        onChange={vi.fn()}
        open={false}
        onOpenChange={onOpenChange}
      />
    )

    const strip = screen.getByRole('button', { name: 'Conexões' })
    expect(strip).toHaveAttribute('aria-expanded', 'false')
    expect(within(strip).getByText('3')).toBeInTheDocument()
    expect(screen.queryByText('Vincular task...')).not.toBeInTheDocument()

    await userEvent.click(strip)
    expect(onOpenChange).toHaveBeenCalledWith(true)
  })

  it('o total conta só os vínculos que ainda existem (um id órfão não entra)', () => {
    render(
      <NoteLinksDrawer
        noteId="self"
        taskIds={['aberta', 'apagada']}
        connections={['ja', 'sumiu']}
        goalIds={['g1', 'nao-existe']}
        onChange={vi.fn()}
        open={false}
        onOpenChange={vi.fn()}
      />
    )
    const strip = screen.getByRole('button', { name: 'Conexões' })
    expect(within(strip).getByText('3')).toBeInTheDocument()
  })

  it('aberta, mostra as três listas e o botão de recolher', async () => {
    const { onOpenChange } = renderDrawer({
      taskIds: ['aberta'],
      connections: ['ja'],
      goalIds: ['g1']
    })

    const drawer = screen.getByRole('complementary', { name: 'Conexões' })
    expect(within(drawer).getByText('Tasks (1)')).toBeInTheDocument()
    expect(within(drawer).getByText('Notas (1)')).toBeInTheDocument()
    expect(within(drawer).getByText('Metas (1)')).toBeInTheDocument()
    expect(within(drawer).getByText('Tarefa aberta')).toBeInTheDocument()
    expect(within(drawer).getByText('Nota já ligada')).toBeInTheDocument()
    expect(within(drawer).getByText('Meta g1')).toBeInTheDocument()

    await userEvent.click(within(drawer).getByRole('button', { name: 'Recolher conexões' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('vincular uma task chama onChange só com taskIds, com o id acrescentado', async () => {
    const { onChange } = renderDrawer({ taskIds: ['aberta'] })

    await userEvent.click(screen.getByRole('button', { name: /Vincular task/ }))
    await userEvent.click(screen.getByRole('button', { name: /Tarefa outra/ }))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ taskIds: ['aberta', 'outra'] })
  })

  it('o menu de tasks não oferece tarefas concluídas, de projeto arquivado nem as já vinculadas', async () => {
    renderDrawer({ taskIds: ['aberta'] })

    await userEvent.click(screen.getByRole('button', { name: /Vincular task/ }))
    expect(screen.getByRole('button', { name: /Tarefa outra/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tarefa feita/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tarefa de-arquivado/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Tarefa aberta/ })).not.toBeInTheDocument()
  })

  it('remover um vínculo o retira e chama onChange só com a lista certa', async () => {
    const { onChange } = renderDrawer({ goalIds: ['g1', 'g2'] })

    await userEvent.click(screen.getByRole('button', { name: 'Remover vínculo com Meta g1' }))
    expect(onChange).toHaveBeenCalledWith({ goalIds: ['g2'] })
  })

  it('conectar nota não oferece a própria nota, blocos de texto, notas concluídas nem as já ligadas', async () => {
    const { onChange } = renderDrawer({ connections: ['ja'] })

    await userEvent.click(screen.getByRole('button', { name: /Conectar nota/ }))
    expect(screen.getByRole('button', { name: /Outra nota/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Esta nota/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Bloco de texto/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nota pronta/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Nota já ligada$/ })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Outra nota/ }))
    expect(onChange).toHaveBeenCalledWith({ connections: ['ja', 'outra'] })
  })

  it('o filtro do menu reduz os resultados e mostra "Nenhum resultado" quando nada bate', async () => {
    renderDrawer()

    await userEvent.click(screen.getByRole('button', { name: /Vincular meta/ }))
    await userEvent.type(screen.getByPlaceholderText('Filtrar...'), 'g2')
    expect(screen.getByRole('button', { name: /Meta g2/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Meta g1/ })).not.toBeInTheDocument()

    await userEvent.clear(screen.getByPlaceholderText('Filtrar...'))
    await userEvent.type(screen.getByPlaceholderText('Filtrar...'), 'zzz')
    expect(screen.getByText('Nenhum resultado')).toBeInTheDocument()
  })

  it('Escape com um menu aberto fecha só o menu e o evento não chega ao resto da tela', async () => {
    const onOpenChange = vi.fn()
    renderDrawer({ onOpenChange })
    const reached: string[] = []
    const spy = (e: KeyboardEvent): void => {
      reached.push(e.key)
    }
    window.addEventListener('keydown', spy)

    await userEvent.click(screen.getByRole('button', { name: /Vincular meta/ }))
    expect(screen.getByPlaceholderText('Filtrar...')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    window.removeEventListener('keydown', spy)
    expect(screen.queryByPlaceholderText('Filtrar...')).not.toBeInTheDocument()
    // O painel escuta Escape na janela: se o evento chegasse lá, ele fecharia junto.
    expect(reached).not.toContain('Escape')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('a gaveta nunca passa de 288 px nem da largura do painel', () => {
    renderDrawer()
    const drawer = screen.getByRole('complementary', { name: 'Conexões' })
    expect(drawer.className).toContain('w-72')
    expect(drawer.className).toContain('max-w-full')
  })
})
