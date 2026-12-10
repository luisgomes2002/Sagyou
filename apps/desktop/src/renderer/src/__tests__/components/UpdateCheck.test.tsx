import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UpdateCheck } from '../../components/layout/UpdateCheck'
import { UpdateSettings } from '../../components/settings/UpdateSettings'

let push: (status: unknown) => void
let check: ReturnType<typeof vi.fn>

function setup(state = 'none'): void {
  check = vi.fn().mockResolvedValue({ state })
  window.electronAPI ??= {} as never
  window.electronAPI.update = {
    status: vi.fn().mockResolvedValue({ state }),
    check,
    install: vi.fn(),
    openRelease: vi.fn(),
    onStatusChanged: vi.fn((listener: typeof push) => {
      push = listener
      return vi.fn()
    })
  } as never
}

const button = (): HTMLElement => screen.getByRole('button', { name: 'Procurar atualização' })
const message = (): string => screen.getByRole('status').textContent ?? ''

beforeEach(() => setup())

describe('procurar atualização na barra de título', () => {
  it('não diz nada até ser pedido', async () => {
    render(<UpdateCheck />)
    await act(async () => {})
    expect(message()).toBe('')
  })

  it.each([
    ['none', 'Você já está na versão mais recente'],
    ['disabled', 'Só no app instalado'],
    ['error', 'Não foi possível verificar'],
    ['manual', 'Há uma versão nova']
  ])('depois do clique, o estado %s diz "%s"', async (state, text) => {
    setup(state)
    const user = userEvent.setup()
    render(<UpdateCheck />)
    await user.click(button())
    expect(check).toHaveBeenCalledOnce()
    expect(message()).toBe(text)
  })

  it('acompanha a procura e o download, sem deixar pedir de novo', async () => {
    const user = userEvent.setup()
    render(<UpdateCheck />)
    await user.click(button())
    act(() => push({ state: 'checking' }))
    expect(message()).toBe('Procurando…')
    expect(button()).toBeDisabled()
    act(() => push({ state: 'downloading', percent: 40 }))
    expect(message()).toBe('Baixando 40%')
    expect(button()).toBeDisabled()
  })

  it('uma falha ao pedir vira mensagem', async () => {
    check.mockRejectedValue(new Error('bloqueado'))
    const user = userEvent.setup()
    render(<UpdateCheck />)
    await user.click(button())
    expect(message()).toBe('Não foi possível verificar')
  })
})

describe('procurar atualização em Sistema', () => {
  it('tem o botão', async () => {
    const user = userEvent.setup()
    render(<UpdateSettings />)
    await user.click(await screen.findByRole('button', { name: 'Procurar atualização' }))
    expect(check).toHaveBeenCalledOnce()
  })
})
