import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'fs'
import { join } from 'path'
import { TerminalAppearance } from '../../components/settings/TerminalAppearance'
import { useSeeThrough, useTerminalAppearance } from '../../hooks/useTerminalAppearance'

let setPrefs: ReturnType<typeof vi.fn>
let relaunch: ReturnType<typeof vi.fn>

function setup({
  platform = 'win32',
  choice = 'solid',
  active = 'solid',
  options = ['solid', 'transparent', 'acrylic'],
  runs = 0,
  terminals = 0
} = {}): void {
  setPrefs = vi.fn().mockResolvedValue({})
  relaunch = vi.fn().mockResolvedValue({ success: true })
  window.electronAPI ??= {} as never
  window.electronAPI.desktop = {
    getPrefs: vi.fn().mockResolvedValue({
      platform,
      terminalBackground: choice,
      terminalBackgroundActive: active,
      terminalBackgrounds: options,
      terminalOpacity: 80
    }),
    setPrefs,
    relaunch
  } as never
  window.electronAPI.ai ??= {} as never
  window.electronAPI.ai.codeAgent = {
    status: vi.fn().mockResolvedValue({ runs: Array.from({ length: runs }, () => ({})) })
  } as never
  window.electronAPI.terminals = {
    list: vi.fn().mockResolvedValue(Array.from({ length: terminals }, () => ({})))
  } as never
  window.electronAPI.rcServers = undefined as never
}

const radio = (name: string): HTMLElement => screen.getByRole('radio', { name })
const slider = (): HTMLElement => screen.getByRole('slider', { name: 'Opacidade do fundo' })
const alpha = (): string => document.documentElement.style.getPropertyValue('--terminal-alpha')

const show = async (): Promise<ReturnType<typeof render>> => {
  const view = render(<TerminalAppearance />)
  await screen.findByRole('radio', { name: 'Sólido' })
  return view
}

beforeEach(() => {
  useTerminalAppearance.setState({
    choice: 'solid',
    active: 'solid',
    options: ['solid'],
    opacity: 100
  })
  document.documentElement.removeAttribute('data-see-through')
  document.documentElement.style.removeProperty('--terminal-alpha')
})

describe('fundo do terminal em Aparência', () => {
  it('deixa escolher entre os fundos que o sistema desenha', async () => {
    setup()
    const user = userEvent.setup()
    await show()
    expect(radio('Sólido')).toBeChecked()
    expect(slider()).toBeDisabled()

    await user.click(radio('Transparente'))
    expect(setPrefs).toHaveBeenLastCalledWith({ terminalBackground: 'transparent' })
    expect(slider()).toBeEnabled()
    expect(screen.getByText(/pode não redimensionar pela borda/)).toBeInTheDocument()

    await user.click(radio('Fosco'))
    expect(screen.getByText(/aparece desfocado/)).toBeInTheDocument()
  })

  it('no Linux não há fosco e a nota fala do ambiente gráfico', async () => {
    setup({ platform: 'linux', choice: 'transparent', options: ['solid', 'transparent'] })
    await show()
    expect(screen.queryByRole('radio', { name: 'Fosco' })).toBeNull()
    expect(screen.getByText('Depende do seu ambiente gráfico.')).toBeInTheDocument()
  })

  it('some onde só existe o sólido', async () => {
    setup({ platform: 'darwin', options: ['solid'] })
    const { container } = render(<TerminalAppearance />)
    await act(async () => {})
    expect(container).toBeEmptyDOMElement()
  })

  it('a opacidade muda na hora, com o fundo já em uso', async () => {
    setup({ choice: 'transparent', active: 'transparent' })
    await show()
    expect(alpha()).toBe('0.8')
    fireEvent.change(slider(), { target: { value: '55' } })
    expect(alpha()).toBe('0.55')
    expect(setPrefs).toHaveBeenLastCalledWith({ terminalOpacity: 55 })
    expect(screen.queryByText('Reinicie o Sagyou para aplicar.')).toBeNull()
  })

  it('trocar o fundo pede para reiniciar; "Depois" só esconde o aviso', async () => {
    setup()
    const user = userEvent.setup()
    await show()
    await user.click(radio('Fosco'))
    expect(screen.getByText('Reinicie o Sagyou para aplicar.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Depois' }))
    expect(screen.queryByText('Reinicie o Sagyou para aplicar.')).toBeNull()
    expect(relaunch).not.toHaveBeenCalled()
  })

  it('sem nada rodando reinicia direto', async () => {
    setup({ choice: 'acrylic' })
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: 'Reiniciar agora' }))
    expect(relaunch).toHaveBeenCalledOnce()
  })

  it('com sessões abertas diz o que vai encerrar e pede confirmação', async () => {
    setup({ choice: 'acrylic', runs: 2, terminals: 1 })
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: 'Reiniciar agora' }))
    expect(
      screen.getByText(
        'Reiniciar vai encerrar o que está rodando: 2 sessões de agente, 1 terminal. Continuar?'
      )
    ).toBeInTheDocument()
    expect(relaunch).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Reiniciar' }))
    expect(relaunch).toHaveBeenCalledOnce()
  })

  it('mostra por que não reiniciou', async () => {
    setup({ choice: 'acrylic' })
    relaunch.mockResolvedValue({ success: false, error: 'Não foi possível salvar.' })
    const user = userEvent.setup()
    await show()
    await user.click(screen.getByRole('button', { name: 'Reiniciar agora' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar.')
  })
})

function Screen({ session }: { session: boolean }): null {
  useSeeThrough(session)
  return null
}

describe('só o terminal deixa ver através', () => {
  const attribute = (): string | null => document.documentElement.getAttribute('data-see-through')

  it('com uma sessão na tela, e volta a ser opaco ao sair dela', () => {
    useTerminalAppearance.setState({ active: 'transparent' })
    const view = render(<Screen session />)
    expect(attribute()).toBe('true')
    view.rerender(<Screen session={false} />)
    expect(attribute()).toBeNull()
    view.rerender(<Screen session />)
    // Leaving the screen, locking included, takes the attribute with it.
    view.unmount()
    expect(attribute()).toBeNull()
  })

  it('nunca com o fundo sólido', () => {
    useTerminalAppearance.setState({ active: 'solid' })
    render(<Screen session />)
    expect(attribute()).toBeNull()
  })

  // xterm.css paints its viewport pure black, which hid everything behind the window.
  it('o preto fixo do xterm não cobre o fundo', () => {
    const css = readFileSync(join(__dirname, '../../index.css'), 'utf-8').replace(/\r\n/g, '\n')
    expect(css).toContain(
      '.terminal-surface .xterm .xterm-viewport {\n  background-color: transparent;\n}'
    )
  })

  it('o CSS só esvazia o que está marcado', () => {
    const css = readFileSync(join(__dirname, '../../index.css'), 'utf-8').replace(/\r\n/g, '\n')
    expect(css).toContain("html[data-see-through='true'] .see-through")
    expect(css).toContain('background-color: transparent !important;')
  })
})
