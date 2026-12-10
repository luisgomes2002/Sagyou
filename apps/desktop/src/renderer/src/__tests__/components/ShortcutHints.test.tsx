import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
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
