import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UpdateSettings } from '../../components/settings/UpdateSettings'

let check: ReturnType<typeof vi.fn>

function setup(state = 'none'): void {
  check = vi.fn().mockResolvedValue({ state })
  window.electronAPI ??= {} as never
  window.electronAPI.update = {
    status: vi.fn().mockResolvedValue({ state }),
    check,
    install: vi.fn(),
    openRelease: vi.fn(),
    onStatusChanged: vi.fn(() => vi.fn())
  } as never
}

beforeEach(() => setup())

describe('procurar atualização em Sistema', () => {
  it('tem o botão', async () => {
    const user = userEvent.setup()
    render(<UpdateSettings />)
    await user.click(await screen.findByRole('button', { name: 'Procurar atualização' }))
    expect(check).toHaveBeenCalledOnce()
  })
})
