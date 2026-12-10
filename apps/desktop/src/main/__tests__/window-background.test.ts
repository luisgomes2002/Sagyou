// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

const created = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('electron', () => ({
  BrowserWindow: class {
    webContents = { send: vi.fn(), setWindowOpenHandler: vi.fn(), on: vi.fn(), getURL: () => '' }
    constructor(options: Record<string, unknown>) {
      created.push(options)
    }
    on(): void {}
    loadFile(): void {}
    loadURL(): void {}
  },
  shell: { openExternal: vi.fn() }
}))

import { createManagedWindow } from '../handlers/window'

const open = (background?: 'solid' | 'transparent' | 'acrylic'): Record<string, unknown> => {
  createManagedWindow({
    preloadPath: 'p',
    productionPagePath: 'i',
    isDev: false,
    background
  })
  return created.at(-1)!
}

describe('janela e fundo do terminal', () => {
  it('sólido cria a janela exatamente como antes', () => {
    for (const options of [open(), open('solid')]) {
      expect(options).not.toHaveProperty('transparent')
      expect(options).not.toHaveProperty('backgroundColor')
      expect(options).not.toHaveProperty('backgroundMaterial')
      expect(options.frame).toBe(false)
    }
  })

  it('transparente', () => {
    expect(open('transparent')).toMatchObject({ transparent: true, backgroundColor: '#00000000' })
  })

  it('fosco', () => {
    const options = open('acrylic')
    expect(options).toMatchObject({ backgroundMaterial: 'acrylic', backgroundColor: '#00000000' })
    expect(options).not.toHaveProperty('transparent')
  })
})
