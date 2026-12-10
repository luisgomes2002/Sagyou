import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FieldHint } from '../../components/ShortcutHint'
import { SessionTabs, type SessionItem } from '../../components/ai/fleet/SessionTabs'
import { ModalBase } from '../../components/ModalBase'
import { ShortcutBar } from '../../components/ai/fleet/ShortcutBar'
import { SHORTCUTS } from '../../utils/shortcuts'
import { GUIDE_CHAPTERS, articleText } from '../../guide/content'

vi.hoisted(() => {
  Object.assign(window, { electron: { process: { platform: 'win32' } } })
})

const bar = (): string => screen.getByRole('note', { name: 'Atalhos' }).textContent ?? ''

describe('barrinha de atalhos', () => {
  it('numa sessão só mostra o que vale ali', () => {
    render(<ShortcutBar split={false} canSplit={false} />)
    expect(bar()).toContain('Ctrl+Shift+F')
    expect(bar()).toContain('Ctrl+Shift+C')
    expect(bar()).not.toContain('Alt+setas')
    expect(bar()).not.toContain('Arraste')
  })

  it('num terminal comum mostra como fechá-lo', () => {
    const { rerender } = render(<ShortcutBar split={false} canSplit={false} shell />)
    expect(bar()).toContain('Ctrl+Shift+W')
    rerender(<ShortcutBar split={false} canSplit={false} shell={false} />)
    expect(bar()).not.toContain('Ctrl+Shift+W')
  })

  it('com duas sessões ou mais mostra como trocar', () => {
    const { rerender } = render(<ShortcutBar split={false} canSplit={false} canSwitch />)
    expect(bar()).toContain('Alt+1…9')
    rerender(<ShortcutBar split={false} canSplit={false} />)
    expect(bar()).not.toContain('Alt+1…9')
  })

  it('com outra sessão aberta ensina a dividir', () => {
    render(<ShortcutBar split={false} canSplit />)
    expect(bar()).toContain('Arraste uma aba para dividir a tela')
  })

  it('quebra a linha em vez de cortar atalhos numa janela estreita', () => {
    render(<ShortcutBar split canSplit />)
    const note = screen.getByRole('note', { name: 'Atalhos' })
    expect(note.className).toContain('flex-wrap')
    expect(note.className).not.toContain('overflow-hidden')
  })

  it('dividida mostra os atalhos de painel', () => {
    render(<ShortcutBar split canSplit />)
    for (const keys of ['Alt+setas', 'Ctrl+Shift+Enter', 'Ctrl+Shift+M'])
      expect(bar()).toContain(keys)
    expect(bar()).not.toContain('Arraste')
  })
})

describe('atalhos em Como funciona', () => {
  it('o artigo traz a mesma lista da barrinha', () => {
    const article = GUIDE_CHAPTERS.flatMap((chapter) => chapter.articles).find(
      (item) => item.id === 'sessoes-atalhos'
    )!
    expect(article.title).toBe('Atalhos de teclado')
    for (const shortcut of SHORTCUTS) {
      expect(articleText(article)).toContain(shortcut.keys)
      expect(articleText(article)).toContain(shortcut.action)
    }
    for (const keys of ['Ctrl+1', 'Ctrl+,', 'Alt+1…9', 'Ctrl+Tab', 'Ctrl+Shift+Tab'])
      expect(SHORTCUTS.map((item) => item.keys)).toContain(keys)
  })
})

describe('versão do app', () => {
  it('aparece ao lado do nome, na barra de título', async () => {
    window.electronAPI ??= {} as never
    window.electronAPI.window = {
      isMaximized: vi.fn().mockResolvedValue(false),
      onMaximizedChange: vi.fn(() => vi.fn())
    } as never
    const { TitleBar } = await import('../../components/layout/TitleBar')
    render(<TitleBar />)
    expect(screen.getByText('v0.0.0-test')).toBeInTheDocument()
    // Different sizes: aligned by the text's baseline, not by the middle of each box.
    expect(screen.getByText('v0.0.0-test').parentElement!.className).toContain('items-baseline')
    // Looking for an update is in Configurações → Sistema, not up here.
    expect(screen.queryByRole('button', { name: 'Procurar atualização' })).toBeNull()
  })
})

describe('dicas', () => {
  it('a do campo aparece só com o cursor nele e o descreve', () => {
    render(
      <FieldHint text="Enter salva · Esc cancela">
        <input aria-label="Nome da sprint" />
      </FieldHint>
    )
    const field = screen.getByLabelText('Nome da sprint')
    expect(screen.queryByText('Enter salva · Esc cancela')).toBeNull()
    fireEvent.focus(field)
    const hint = screen.getByText('Enter salva · Esc cancela')
    expect(field).toHaveAttribute('aria-describedby', hint.id)
    fireEvent.blur(field)
    expect(screen.queryByText('Enter salva · Esc cancela')).toBeNull()
  })

  it('a do card só aparece com o foco vindo do teclado, e some quando há erro', () => {
    const { rerender } = render(
      <FieldHint text="setas movem" keyboardOnly>
        <button type="button">alça</button>
      </FieldHint>
    )
    const handle = screen.getByRole('button', { name: 'alça' })
    const matches = vi.spyOn(handle, 'matches').mockReturnValue(false)
    fireEvent.focus(handle)
    expect(screen.queryByText('setas movem')).toBeNull()
    matches.mockReturnValue(true)
    fireEvent.focus(handle)
    expect(screen.getByText('setas movem')).toBeInTheDocument()
    rerender(
      <FieldHint text="setas movem" off>
        <button type="button">alça</button>
      </FieldHint>
    )
    expect(screen.queryByText('setas movem')).toBeNull()
  })

  it('as nove primeiras abas mostram Alt+número; a décima não', () => {
    const items: SessionItem[] = Array.from({ length: 10 }, (_, i) => ({
      key: `run:${i}`,
      kind: 'run',
      title: `Sessão ${i}`,
      subtitle: 'Projeto',
      status: 'running'
    }))
    render(
      <SessionTabs
        items={items}
        selectedKey={null}
        onSelect={vi.fn()}
        onNew={vi.fn()}
        starting={false}
      />
    )
    expect(screen.getByText('Alt+9')).toBeInTheDocument()
    expect(screen.queryByText('Alt+10')).toBeNull()
    expect(screen.getByRole('button', { name: /^Sessão 0 / })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+1'
    )
  })

  it('o diálogo diz o que Esc faz', () => {
    const { rerender } = render(
      <ModalBase open onClose={vi.fn()}>
        <p>conteúdo</p>
      </ModalBase>
    )
    expect(screen.getByText('Esc fecha')).toBeInTheDocument()
    rerender(
      <ModalBase open onClose={vi.fn()} escHint="Esc recusa">
        <p>conteúdo</p>
      </ModalBase>
    )
    expect(screen.getByText('Esc recusa')).toBeInTheDocument()
  })
})
