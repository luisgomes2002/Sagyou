// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createRelaunch, type RelaunchDeps } from '../modules/desktop/relaunch'

function setup(over: Partial<RelaunchDeps> = {}): {
  steps: string[]
  deps: RelaunchDeps
} {
  const steps: string[] = []
  const deps: RelaunchDeps = {
    stopAgentTimers: async () => void steps.push('timers'),
    flush: async () => {
      steps.push('save')
      return true
    },
    allowClose: () => void steps.push('allow'),
    relaunch: vi.fn(() => void steps.push('relaunch')),
    quit: () => void steps.push('quit'),
    abort: () => void steps.push('abort'),
    argv: ['electron.exe', 'app', '--hidden', '--x'],
    appImage: undefined,
    ...over
  }
  return { steps, deps }
}

describe('reiniciar o Sagyou', () => {
  it('para os cronômetros, salva, libera o fechamento, relança e sai, nesta ordem', async () => {
    const { steps, deps } = setup()
    expect(await createRelaunch(deps)()).toEqual({ success: true })
    expect(steps).toEqual(['timers', 'save', 'allow', 'relaunch', 'quit'])
    // Never hidden: the user asked for it, so the window has to come back.
    expect(deps.relaunch).toHaveBeenCalledWith({ args: ['app', '--x'] })
  })

  it('no AppImage relança o próprio arquivo', async () => {
    const { deps } = setup({ appImage: '/home/ana/Sagyou.AppImage' })
    await createRelaunch(deps)()
    expect(deps.relaunch).toHaveBeenCalledWith({
      args: ['app', '--x'],
      execPath: '/home/ana/Sagyou.AppImage'
    })
  })

  it('se não salvar, não reinicia e devolve a tela', async () => {
    const { steps, deps } = setup({ flush: async () => false })
    expect(await createRelaunch(deps)()).toEqual({
      success: false,
      error: 'Não foi possível salvar. O Sagyou não foi reiniciado.'
    })
    expect(steps).toEqual(['timers', 'abort'])
  })

  it('um segundo clique enquanto reinicia não reinicia duas vezes', async () => {
    const { deps } = setup()
    const relaunch = createRelaunch(deps)
    await Promise.all([relaunch(), relaunch()])
    expect(deps.relaunch).toHaveBeenCalledOnce()
  })
})
