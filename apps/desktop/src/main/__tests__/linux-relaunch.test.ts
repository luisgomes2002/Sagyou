// @vitest-environment node
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
import { installLinuxRelaunch } from '../modules/desktop/linux-relaunch'

// Electron's app.relaunch() starts the new process through Chromium's launcher,
// which sets no_new_privs on it. With that flag pkexec answers "must be setuid
// root" and exits 127, so after an update (electron-updater relaunches this way)
// the next .deb install failed, and sudo failed in the terminals. Measured in a
// Linux container: relaunch() -> NoNewPrivs=1, child_process.spawn -> NoNewPrivs=0.

interface Made {
  app: { relaunch: (options?: { args?: string[]; execPath?: string }) => void }
  original: ReturnType<typeof vi.fn>
  spawn: ReturnType<typeof vi.fn>
  waiters: Array<{ unref: ReturnType<typeof vi.fn>; kill: ReturnType<typeof vi.fn> }>
  call: (index: number) => { command: string; args: string[]; options: unknown }
}

function make(platform: NodeJS.Platform = 'linux'): Made {
  const original = vi.fn()
  const app = { relaunch: original }
  const waiters: Array<{ unref: ReturnType<typeof vi.fn>; kill: ReturnType<typeof vi.fn> }> = []
  const spawn = vi.fn(() => {
    const waiter = { unref: vi.fn(), kill: vi.fn() }
    waiters.push(waiter)
    return waiter
  })
  installLinuxRelaunch(app, {
    platform,
    execPath: '/opt/Sagyou/sagyou',
    argv: ['/opt/Sagyou/sagyou', '--hidden'],
    pid: 4242,
    spawn
  })
  const call = (index: number): { command: string; args: string[]; options: unknown } => {
    const [command, args, options] = spawn.mock.calls[index] as unknown as [
      string,
      string[],
      unknown
    ]
    return { command, args, options }
  }
  return { app, original, spawn, waiters, call }
}

describe('reinício do app no Linux', () => {
  it('não usa o app.relaunch do Electron: lança um sh que espera este pid sair e executa o app', () => {
    const { app, original, spawn, waiters, call } = make()
    app.relaunch()
    expect(original).not.toHaveBeenCalled()
    expect(spawn).toHaveBeenCalledTimes(1)
    const { command, args, options } = call(0)
    expect(command).toBe('/bin/sh')
    // sh -c <script> <$0> <pid to wait for> <executable> <args…>
    expect(args.slice(0, 2)).toEqual(['-c', expect.stringContaining('kill -0 "$1"')])
    expect(args.slice(3)).toEqual(['4242', '/opt/Sagyou/sagyou', '--hidden'])
    expect(options).toMatchObject({ detached: true, stdio: 'ignore' })
    expect(waiters[0].unref).toHaveBeenCalled()
  })

  it('usa os args e o executável pedidos (AppImage)', () => {
    const { app, call } = make()
    app.relaunch({ args: ['--foo'], execPath: '/tmp/Sagyou.AppImage' })
    expect(call(0).args.slice(4)).toEqual(['/tmp/Sagyou.AppImage', '--foo'])
  })

  it('o último pedido vence: o espera anterior é encerrado e sobra um reinício só', () => {
    const { app, waiters, call } = make()
    app.relaunch({ args: ['--a'] })
    app.relaunch({ args: ['--b'] })
    expect(waiters[0].kill).toHaveBeenCalledTimes(1)
    expect(waiters[1].kill).not.toHaveBeenCalled()
    expect(call(1).args.at(-1)).toBe('--b')
  })

  it('um spawn que falha não derruba a atualização nem o fechamento', () => {
    const { app, spawn } = make()
    spawn.mockImplementationOnce(() => {
      throw new Error('EAGAIN')
    })
    expect(() => app.relaunch()).not.toThrow()
  })

  it('só troca no Linux', () => {
    const { app, original, spawn } = make('win32')
    app.relaunch()
    expect(original).toHaveBeenCalledTimes(1)
    expect(spawn).not.toHaveBeenCalled()
  })

  it('o main instala a troca antes de o app ficar pronto (reinício de atualização, de "Reiniciar agora" e de wipe)', () => {
    const index = readFileSync(join(__dirname, '..', 'index.ts'), 'utf8')
    expect(index).toMatch(/installLinuxRelaunch\(app\b/)
    expect(index.indexOf('installLinuxRelaunch(app')).toBeLessThan(
      index.indexOf('app.whenReady()')
    )
  })
})
