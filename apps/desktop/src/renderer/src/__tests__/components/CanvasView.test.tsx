// Canvas com o editor da nota num painel à direita (spec 2026-12-09-notas-painel-lateral).
import { act, fireEvent, render, screen, type RenderResult } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/ElectronStorage', () => {
  return {
    ElectronStorage: vi.fn(function ElectronStorage(this: Record<string, unknown>) {
      this.load = vi.fn().mockResolvedValue({})
      this.save = vi.fn().mockResolvedValue(undefined)
    })
  }
})

import { CanvasView } from '../../components/views/CanvasView'
import { useKanbanStore } from '../../store/kanban'
import { NOTE_AUTOSAVE_MS, NOTE_PANEL_CLOSE_FALLBACK_MS } from '../../utils/notePanel'
import { DEFAULT_UI_PREFERENCES, NOTE_COLORS } from '@sagyou/core/types'
import type { Project, StickyNote } from '@sagyou/core/types'

const now = '2026-12-09T10:00:00.000Z'

const project = (id: string): Project => ({
  id,
  name: `Projeto ${id}`,
  color: '#7c3aed',
  columns: [{ id: `${id}-done`, name: 'Done', order: 0 }],
  createdAt: now,
  updatedAt: now
})

const note = (id: string, content: string, extra: Partial<StickyNote> = {}): StickyNote => ({
  id,
  projectId: 'p1',
  content,
  color: NOTE_COLORS[0],
  x: 100,
  y: 100,
  width: 200,
  height: 150,
  createdAt: now,
  updatedAt: now,
  ...extra
})

const originalCreateNote = useKanbanStore.getState().createNote

let observerCallback: ResizeObserverCallback | null = null
class FakeResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    observerCallback = callback
  }
  observe(): void {
    // O teste dispara o callback à mão.
  }
  unobserve(): void {
    // Sem efeito.
  }
  disconnect(): void {
    // Sem efeito.
  }
}

/** O jsdom não mede nada: o teste diz qual é a largura da área do Canvas. */
function setAreaWidth(width: number): void {
  act(() => {
    observerCallback?.([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver)
  })
}

function rect(left: number, top: number, width: number, height = 600): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {
      return {}
    }
  } as DOMRect
}

type Harness = RenderResult & { area: () => HTMLElement; root: () => HTMLElement }

function renderCanvas(projectId = 'p1', key = 'a'): Harness {
  const view = render(
    <CanvasView key={key} project={project(projectId)} tasks={[]} onCreateTask={vi.fn()} />
  )
  const area = (): HTMLElement => screen.getByTestId('canvas-area')
  const root = (): HTMLElement => area().parentElement as HTMLElement
  return { ...view, area, root }
}

const card = (id: string): HTMLElement =>
  document.querySelector(`[data-note-id="${id}"]`) as HTMLElement
const textField = (): HTMLTextAreaElement =>
  screen.getByPlaceholderText('Escreva o conteúdo da nota...') as HTMLTextAreaElement
const panel = (): HTMLElement | null => screen.queryByRole('region', { name: 'Editor da nota' })
const storeNote = (id: string): StickyNote | undefined =>
  useKanbanStore.getState().notes.find((n) => n.id === id)
const transform = (area: HTMLElement): string =>
  (area.firstElementChild as HTMLElement).style.transform

describe('CanvasView com o painel da nota', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    observerCallback = null
    useKanbanStore.setState({
      notes: [
        note('n1', 'Nota um'),
        note('n2', 'Nota dois', { x: 400 }),
        note('t1', 'Título livre', { type: 'text', color: 'transparent', y: 400 })
      ],
      uiPreferences: { ...DEFAULT_UI_PREFERENCES },
      createNote: originalCreateNote
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  describe('abrir e trocar de nota', () => {
    it('clicar no corpo de uma nota comum abre o painel com o texto dela', () => {
      renderCanvas()
      setAreaWidth(1200)
      expect(panel()).not.toBeInTheDocument()

      fireEvent.click(screen.getByText('Nota um'))

      expect(panel()).toBeInTheDocument()
      expect(textField().value).toBe('Nota um')
      expect(textField()).toHaveFocus()
    })

    it('clicar num bloco de texto não abre o painel', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByRole('textbox', { name: 'Texto do canvas' }))
      expect(panel()).not.toBeInTheDocument()
    })

    it('com o painel aberto, clicar em outra nota troca o conteúdo e grava a anterior na hora', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'editada' } })

      fireEvent.click(screen.getByText('Nota dois'))

      expect(panel()).toBeInTheDocument()
      expect(textField().value).toBe('Nota dois')
      // Sem esperar 1500 ms: a troca grava o que estava pendente.
      expect(storeNote('n1')?.content).toBe('editada')
      // E só nela: a nota para a qual se trocou não é tocada.
      expect(storeNote('n2')?.content).toBe('Nota dois')
    })

    it('o card da nota aberta acompanha o que se digita, antes da gravação', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))

      fireEvent.change(textField(), { target: { value: 'digitando agora' } })

      expect(card('n1')).toHaveTextContent('digitando agora')
      // A store ainda tem o texto antigo: a gravação vem depois da pausa.
      expect(storeNote('n1')?.content).toBe('Nota um')
    })

    it('clicar numa nota não põe borda de destaque no card', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      expect(card('n1')).not.toHaveClass('ring-4')
    })

    it('o painel fica depois do canvas, à direita', () => {
      const { area, root } = renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      expect(root().firstElementChild).toBe(area())
      expect(root().lastElementChild).toBe(screen.getByTestId('note-panel-slot'))
    })

    it('com animação, o painel só sai quando termina de deslizar', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false }))
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))

      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
      const slot = screen.getByTestId('note-panel-slot')
      expect(slot).toHaveAttribute('data-closing', 'true')

      // Sem AnimationEvent no jsdom, o React escuta o nome com prefixo.
      fireEvent(slot, new Event('webkitAnimationEnd', { bubbles: true }))
      expect(panel()).not.toBeInTheDocument()
    })

    it('sem o fim da animação, o painel sai pelo tempo limite', () => {
      vi.useFakeTimers()
      vi.stubGlobal('matchMedia', () => ({ matches: false }))
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))

      act(() => {
        vi.advanceTimersByTime(NOTE_PANEL_CLOSE_FALLBACK_MS)
      })
      expect(panel()).not.toBeInTheDocument()
    })

    it('clicar em outra nota enquanto fecha mantém o painel aberto nela', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false }))
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))

      fireEvent.click(screen.getByText('Nota dois'))

      expect(screen.getByTestId('note-panel-slot')).toHaveAttribute('data-closing', 'false')
      expect(textField().value).toBe('Nota dois')
    })

    it('ao fechar, o foco volta para o card da nota', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))

      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))

      expect(panel()).not.toBeInTheDocument()
      expect(card('n1')).toHaveFocus()
    })
  })

  describe('largura', () => {
    it('divide a área ao meio quando não há largura salva', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      expect(panel()?.parentElement).toHaveStyle({ width: '600px' })
    })

    it('usa a largura salva nas preferências', () => {
      useKanbanStore.setState({
        uiPreferences: { ...DEFAULT_UI_PREFERENCES, notePanelWidth: 0.3 }
      })
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      expect(panel()?.parentElement).toHaveStyle({ width: '360px' })
    })

    it('arrastar o divisor mostra a prévia e só grava a preferência ao soltar', () => {
      const { root } = renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      vi.spyOn(root(), 'getBoundingClientRect').mockReturnValue(rect(0, 0, 1200))
      const separator = screen.getByRole('separator', { name: 'Redimensionar o painel da nota' })

      fireEvent.mouseDown(separator, { button: 0, clientX: 600 })
      fireEvent.mouseMove(window, { clientX: 780 })
      expect(panel()?.parentElement).toHaveStyle({ width: '420px' })
      expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBeUndefined()

      fireEvent.mouseUp(window)
      expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBe(0.35)
      expect(panel()?.parentElement).toHaveStyle({ width: '420px' })
    })

    it('fechar o painel no meio de um arrasto descarta a largura de prévia', () => {
      const { root } = renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      vi.spyOn(root(), 'getBoundingClientRect').mockReturnValue(rect(0, 0, 1200))
      const separator = screen.getByRole('separator', { name: 'Redimensionar o painel da nota' })
      fireEvent.mouseDown(separator, { button: 0, clientX: 600 })
      fireEvent.mouseMove(window, { clientX: 780 })
      expect(panel()?.parentElement).toHaveStyle({ width: '420px' })

      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
      fireEvent.click(screen.getByText('Nota um'))

      expect(panel()?.parentElement).toHaveStyle({ width: '600px' })
      expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBeUndefined()
    })

    it('com a área abaixo de 900 px o painel ocupa tudo, sem divisor, e o canvas fica montado e escondido', () => {
      const { area } = renderCanvas()
      setAreaWidth(899)
      fireEvent.click(screen.getByText('Nota um'))

      expect(screen.getByTestId('note-panel-slot')).toHaveStyle({ width: '100%' })
      expect(panel()?.parentElement).toHaveStyle({ width: '899px' })
      expect(screen.queryByRole('separator')).not.toBeInTheDocument()
      expect(area()).toBeInTheDocument()
      expect(area()).toHaveClass('hidden')

      setAreaWidth(1200)
      expect(screen.getByRole('separator')).toBeInTheDocument()
      expect(area()).not.toHaveClass('hidden')
      expect(panel()?.parentElement).toHaveStyle({ width: '600px' })
    })

    it('sem painel aberto o canvas aparece mesmo numa janela estreita', () => {
      const { area } = renderCanvas()
      setAreaWidth(700)
      expect(area()).not.toHaveClass('hidden')
    })
  })

  describe('o canvas ao lado', () => {
    it('zoom e posição não mudam ao abrir e fechar o painel', () => {
      const { area } = renderCanvas()
      setAreaWidth(1200)
      vi.spyOn(area(), 'getBoundingClientRect').mockReturnValue(rect(0, 0, 1200))
      fireEvent.wheel(area(), { deltaY: -100, clientX: 300, clientY: 200 })
      const before = transform(area())
      expect(before).not.toBe('translate(0px, 0px) scale(1)')

      fireEvent.click(screen.getByText('Nota um'))
      expect(transform(area())).toBe(before)
      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
      expect(transform(area())).toBe(before)
    })

    it('a roda continua dando zoom com o painel aberto', () => {
      const { area } = renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      vi.spyOn(area(), 'getBoundingClientRect').mockReturnValue(rect(600, 0, 600))
      const before = transform(area())

      fireEvent.wheel(area(), { deltaY: -100, clientX: 900, clientY: 200 })
      expect(transform(area())).not.toBe(before)
    })

    it('o duplo clique cria a nota no ponto clicado, medido pela área do canvas deslocada', () => {
      const createNote = vi.fn(() => 'novo')
      useKanbanStore.setState({ createNote })
      const { area } = renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      vi.spyOn(area(), 'getBoundingClientRect').mockReturnValue(rect(600, 40, 600))

      fireEvent.doubleClick(area(), { clientX: 700, clientY: 140 })

      expect(createNote).toHaveBeenCalledTimes(1)
      expect(createNote).toHaveBeenCalledWith('p1', { color: NOTE_COLORS[0], x: 0, y: 25 })
    })
  })

  describe('nenhuma tecla se perde', () => {
    it('o salvamento da store (que o bloqueio e o fechamento chamam) grava o texto pendente', async () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'antes de bloquear' } })

      await useKanbanStore.getState()._flushPersist()

      expect(storeNote('n1')?.content).toBe('antes de bloquear')
    })

    it('sair do Canvas (desmontar) grava o texto pendente', () => {
      const { unmount } = renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'ao sair' } })

      unmount()

      expect(storeNote('n1')?.content).toBe('ao sair')
    })

    it('trocar de projeto grava o texto pendente e fecha o painel', () => {
      const { rerender } = renderCanvas('p1')
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'ao trocar de projeto' } })

      rerender(<CanvasView key="a" project={project('p2')} tasks={[]} onCreateTask={vi.fn()} />)

      expect(storeNote('n1')?.content).toBe('ao trocar de projeto')
      expect(panel()).not.toBeInTheDocument()
    })

    it('uma busca que remonta o Canvas grava o texto pendente, e o painel não reaparece', () => {
      const { rerender } = renderCanvas('p1', 'antes')
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'na hora da busca' } })

      rerender(
        <CanvasView key="depois" project={project('p1')} tasks={[]} onCreateTask={vi.fn()} />
      )

      expect(storeNote('n1')?.content).toBe('na hora da busca')
      expect(panel()).not.toBeInTheDocument()
    })

    it('a gravação automática vem 1500 ms depois e preserva a posição que a nota ganhou no canvas', () => {
      vi.useFakeTimers()
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'texto novo' } })
      // A nota é arrastada no canvas enquanto o painel está aberto.
      act(() => {
        useKanbanStore.getState().updateNote('n1', { x: 777, y: 888 })
      })

      act(() => {
        vi.advanceTimersByTime(NOTE_AUTOSAVE_MS)
      })

      expect(storeNote('n1')).toMatchObject({ content: 'texto novo', x: 777, y: 888 })
    })
  })

  describe('a nota some com o painel aberto', () => {
    it('apagada ou removida pelo sync: o painel fecha e a nota não é recriada', () => {
      renderCanvas()
      setAreaWidth(1200)
      fireEvent.click(screen.getByText('Nota um'))
      fireEvent.change(textField(), { target: { value: 'texto pendente' } })

      act(() => {
        useKanbanStore.setState({
          notes: useKanbanStore.getState().notes.filter((n) => n.id !== 'n1')
        })
      })

      expect(panel()).not.toBeInTheDocument()
      expect(storeNote('n1')).toBeUndefined()
    })
  })
})
