import { act, fireEvent, render, screen, type RenderResult } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A gaveta de Conexões tem teste próprio; aqui ela é só um botão que mostra se está aberta.
vi.mock('../../components/NoteLinksDrawer', () => ({
  NoteLinksDrawer: ({
    open,
    onOpenChange
  }: {
    open: boolean
    onOpenChange: (open: boolean) => void
  }) => (
    <button type="button" aria-label="Conexões" onClick={() => onOpenChange(!open)}>
      {open ? 'gaveta aberta' : 'gaveta fechada'}
    </button>
  )
}))

import { NoteEditorPanel } from '../../components/NoteEditorPanel'
import { flushPendingEdits } from '../../services/pendingEdits'
import { NOTE_AUTOSAVE_MS } from '../../utils/notePanel'
import { NOTE_COLORS, type StickyNote } from '@sagyou/core/types'

const baseNote: StickyNote = {
  id: 'n1',
  projectId: 'p1',
  content: 'texto inicial',
  color: NOTE_COLORS[0],
  x: 40,
  y: 50,
  width: 220,
  height: 160,
  fontSize: 18,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z'
}

type Setup = Omit<RenderResult, 'rerender'> & {
  onChange: ReturnType<typeof vi.fn>
  onClose: ReturnType<typeof vi.fn>
  onDraft: ReturnType<typeof vi.fn>
  field: () => HTMLTextAreaElement
  type: (value: string) => void
  rerender: (next: StickyNote) => void
}

function setup(note: StickyNote = baseNote, extra: { linksOpen?: boolean } = {}): Setup {
  const onChange = vi.fn()
  const onClose = vi.fn()
  const onDraft = vi.fn()
  const view = render(
    <NoteEditorPanel
      note={note}
      onChange={onChange}
      onClose={onClose}
      onDraft={onDraft}
      {...extra}
    />
  )
  const field = (): HTMLTextAreaElement =>
    screen.getByPlaceholderText('Escreva o conteúdo da nota...') as HTMLTextAreaElement
  const type = (value: string): void => {
    fireEvent.change(field(), { target: { value } })
  }
  const rerender = (next: StickyNote): void =>
    view.rerender(
      <NoteEditorPanel
        note={next}
        onChange={onChange}
        onClose={onClose}
        onDraft={onDraft}
        {...extra}
      />
    )
  return { ...view, onChange, onClose, onDraft, field, type, rerender }
}

const wait = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

describe('NoteEditorPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('é uma região "Editor da nota", com o foco no texto e o cursor no fim', () => {
    const { field } = setup()
    expect(screen.getByRole('region', { name: 'Editor da nota' })).toBeInTheDocument()
    expect(field()).toHaveFocus()
    expect(field().value).toBe('texto inicial')
    expect(field().selectionStart).toBe('texto inicial'.length)
    expect(field().selectionEnd).toBe('texto inicial'.length)
  })

  it('não tem os botões Salvar nem Salvar e fechar', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar e fechar' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument()
  })

  it('digitar mostra "Salvando…"; a gravação vem aos 1500 ms e mostra "Salvo"', () => {
    const { onChange, type } = setup()

    type('texto novo')
    expect(screen.getByText('Salvando…')).toBeInTheDocument()
    wait(NOTE_AUTOSAVE_MS - 1)
    expect(onChange).not.toHaveBeenCalled()

    wait(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ content: 'texto novo' })
    expect(screen.getByText('Salvo')).toBeInTheDocument()
    expect(screen.queryByText('Salvando…')).not.toBeInTheDocument()
  })

  it('o indicador é anunciado por leitores de tela (aria-live polite)', () => {
    const { type } = setup()
    type('a')
    expect(screen.getByText('Salvando…').closest('[aria-live]')).toHaveAttribute(
      'aria-live',
      'polite'
    )
  })

  it('cada tecla reinicia a espera: duas alterações seguidas viram uma só gravação', () => {
    const { onChange, type } = setup()

    type('a')
    wait(1000)
    type('ab')
    wait(1000)
    expect(onChange).not.toHaveBeenCalled()
    wait(500)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ content: 'ab' })
  })

  it('texto igual ao da nota na store não gera gravação', () => {
    const { onChange, type } = setup()
    type('mudou')
    type('texto inicial')
    wait(NOTE_AUTOSAVE_MS)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('desmontar com texto pendente grava uma vez', () => {
    const { onChange, type, unmount } = setup()
    type('pendente')
    unmount()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ content: 'pendente' })
    wait(NOTE_AUTOSAVE_MS * 2)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('flushPendingEdits (bloqueio, fechamento do app) grava na hora e sem duplicar', () => {
    const { onChange, type } = setup()
    type('antes de bloquear')

    flushPendingEdits()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ content: 'antes de bloquear' })

    wait(NOTE_AUTOSAVE_MS)
    flushPendingEdits()
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('depois de desmontar, flushPendingEdits não chama mais o painel', () => {
    const { onChange, unmount } = setup()
    unmount()
    flushPendingEdits()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('a janela perder o foco grava o texto pendente', () => {
    const { onChange, type } = setup()
    type('saiu da janela')
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(onChange).toHaveBeenCalledWith({ content: 'saiu da janela' })
  })

  it('Fechar grava o pendente e fecha', () => {
    const { onChange, onClose, type } = setup()
    type('ao fechar')
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onChange).toHaveBeenCalledWith({ content: 'ao fechar' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Escape grava o pendente e fecha', () => {
    const { onChange, onClose, type, field } = setup()
    type('com escape')
    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(onChange).toHaveBeenCalledWith({ content: 'com escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('com a gaveta de Conexões aberta, o primeiro Escape fecha só a gaveta', () => {
    const { onClose, field } = setup(baseNote, { linksOpen: true })
    expect(screen.getByText('gaveta aberta')).toBeInTheDocument()

    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(screen.getByText('gaveta fechada')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('um Escape já tratado por um menu (defaultPrevented) não fecha o painel', () => {
    const { onClose, field } = setup()
    const handled = (e: KeyboardEvent): void => e.preventDefault()
    // Roda antes do ouvinte do painel, como o menu da gaveta faz.
    document.body.addEventListener('keydown', handled)
    fireEvent.keyDown(field(), { key: 'Escape' })
    document.body.removeEventListener('keydown', handled)
    expect(onClose).not.toHaveBeenCalled()
  })

  describe('Concluída', () => {
    it('marcar envia só completedAt, com uma data ISO nova quando a nota não tinha', () => {
      const { onChange } = setup({ ...baseNote, completedAt: undefined })
      fireEvent.click(screen.getByRole('checkbox', { name: 'Concluída' }))
      expect(onChange).toHaveBeenCalledTimes(1)
      const sent = onChange.mock.calls[0][0]
      expect(Object.keys(sent)).toEqual(['completedAt'])
      expect(new Date(sent.completedAt).toString()).not.toBe('Invalid Date')
    })

    it('desmarcar envia completedAt: undefined, na hora', () => {
      const { onChange } = setup({ ...baseNote, completedAt: '2026-12-02T10:00:00.000Z' })
      const box = screen.getByRole('checkbox', { name: 'Concluída' })
      expect(box).toBeChecked()
      fireEvent.click(box)
      expect(onChange).toHaveBeenCalledWith({ completedAt: undefined })
      expect(Object.keys(onChange.mock.calls[0][0])).toEqual(['completedAt'])
    })

    it('a nota concluída aparece riscada', () => {
      const { field } = setup({ ...baseNote, completedAt: '2026-12-02T10:00:00.000Z' })
      expect(field().style.textDecoration).toBe('line-through')
    })
  })

  it('cor e borda gravam na hora, cada uma só com o próprio campo', () => {
    const { onChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: `Cor ${NOTE_COLORS[2]}` }))
    expect(onChange).toHaveBeenLastCalledWith({ color: NOTE_COLORS[2] })

    fireEvent.click(screen.getByRole('button', { name: 'Pontilhada' }))
    expect(onChange).toHaveBeenLastCalledWith({ borderStyle: 'dashed' })
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('a cor e a borda mostradas são as da nota na store', () => {
    setup({ ...baseNote, color: NOTE_COLORS[1], borderStyle: 'dashed' })
    expect(screen.getByRole('button', { name: `Cor ${NOTE_COLORS[1]}` })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Pontilhada' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Reta' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('conexão feita no canvas com o painel aberto não é desfeita pela gravação do texto', () => {
    const { onChange, type, rerender } = setup()

    type('texto digitado')
    // Enquanto o texto espera, a nota na store ganha uma conexão (arrastada no canvas).
    rerender({ ...baseNote, connections: ['outra'], taskIds: ['t1'] })
    wait(NOTE_AUTOSAVE_MS)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ content: 'texto digitado' })
  })

  it('nunca envia posição, tamanho, fonte nem imagens', () => {
    const { onChange, type } = setup(baseNote)
    type('x')
    wait(NOTE_AUTOSAVE_MS)
    fireEvent.click(screen.getByRole('button', { name: `Cor ${NOTE_COLORS[3]}` }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Concluída' }))

    const allowed = [
      'content',
      'color',
      'borderStyle',
      'taskIds',
      'connections',
      'goalIds',
      'completedAt'
    ]
    for (const [edit] of onChange.mock.calls) {
      for (const key of Object.keys(edit)) expect(allowed).toContain(key)
    }
  })

  it('cada tecla avisa o rascunho (para o card seguir) e, depois de gravar, devolve null', () => {
    const { onDraft, type } = setup()
    type('a')
    expect(onDraft).toHaveBeenLastCalledWith('a')
    type('ab')
    expect(onDraft).toHaveBeenLastCalledWith('ab')

    wait(NOTE_AUTOSAVE_MS)
    expect(onDraft).toHaveBeenLastCalledWith(null)
  })

  it('um rascunho que voltou ao texto original não desfaz uma mudança que veio de fora', () => {
    const { onChange, field, type, rerender } = setup()
    type('a')
    type('texto inicial')
    rerender({ ...baseNote, content: 'texto do agente' })

    wait(NOTE_AUTOSAVE_MS)

    expect(onChange).not.toHaveBeenCalled()
    expect(field().value).toBe('texto do agente')
  })

  it('um rascunho diferente do original ainda é gravado quando o texto mudou por fora (a última gravação ganha)', () => {
    const { onChange, type, rerender } = setup()
    type('meu texto')
    rerender({ ...baseNote, content: 'texto do agente' })

    wait(NOTE_AUTOSAVE_MS)

    expect(onChange).toHaveBeenCalledWith({ content: 'meu texto' })
  })

  describe('Escape', () => {
    const outside: HTMLElement[] = []
    const mount = (html: string): HTMLElement => {
      const holder = document.createElement('div')
      holder.innerHTML = html
      document.body.appendChild(holder)
      outside.push(holder)
      return holder
    }
    afterEach(() => {
      outside.splice(0).forEach((el) => el.remove())
    })

    it('uma conversão de IME cancelada com Escape não fecha o painel', () => {
      const { onClose, field } = setup()
      fireEvent.keyDown(field(), { key: 'Escape', isComposing: true })
      expect(onClose).not.toHaveBeenCalled()
    })

    it('com o foco fora do painel, num botão (um card, o divisor), fecha', () => {
      const { onClose } = setup()
      const button = mount('<button type="button">card</button>').querySelector('button')!
      button.focus()
      fireEvent.keyDown(button, { key: 'Escape' })
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('com o foco num campo de texto fora do painel, não fecha', () => {
      const { onClose } = setup()
      const input = mount('<input type="text" />').querySelector('input')!
      input.focus()
      fireEvent.keyDown(input, { key: 'Escape' })
      expect(onClose).not.toHaveBeenCalled()
    })

    it('com o foco dentro de um diálogo, não fecha', () => {
      const { onClose } = setup()
      const button = mount('<div role="dialog"><button type="button">ok</button></div>').querySelector(
        'button'
      )!
      button.focus()
      fireEvent.keyDown(button, { key: 'Escape' })
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  it('uma mudança de fora (outro aparelho) aparece no texto quando não há digitação pendente', () => {
    const { field, rerender } = setup()
    rerender({ ...baseNote, content: 'veio do sync' })
    expect(field().value).toBe('veio do sync')
  })

  it('uma mudança de fora não apaga o que está sendo digitado', () => {
    const { field, type, rerender } = setup()
    type('digitando')
    rerender({ ...baseNote, content: 'veio do sync' })
    expect(field().value).toBe('digitando')
  })
})
