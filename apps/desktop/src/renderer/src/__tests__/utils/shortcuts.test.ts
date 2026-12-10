import { describe, expect, it } from 'vitest'
import { sessionShortcut, viewShortcut } from '../../utils/shortcuts'

const key = (init: KeyboardEventInit): KeyboardEvent => new KeyboardEvent('keydown', init)

describe('viewShortcut', () => {
  it('Ctrl ou ⌘ com número escolhe a tela, também no teclado numérico', () => {
    expect(viewShortcut(key({ code: 'Digit1', ctrlKey: true }))).toBe('home')
    expect(viewShortcut(key({ code: 'Digit3', metaKey: true }))).toBe('financial')
    expect(viewShortcut(key({ code: 'Numpad9', ctrlKey: true }))).toBe('canvas')
    expect(viewShortcut(key({ code: 'Comma', ctrlKey: true }))).toBe('settings')
  })

  it('não responde sem Ctrl, nem com Shift, Alt ou AltGr', () => {
    expect(viewShortcut(key({ code: 'Digit1' }))).toBeNull()
    expect(viewShortcut(key({ code: 'Digit1', ctrlKey: true, shiftKey: true }))).toBeNull()
    expect(viewShortcut(key({ code: 'Digit2', ctrlKey: true, altKey: true }))).toBeNull()
  })
})

describe('sessionShortcut', () => {
  it('Alt+número é a posição e Ctrl+Tab é o passo', () => {
    expect(sessionShortcut(key({ code: 'Digit1', altKey: true }))).toEqual({ index: 0 })
    expect(sessionShortcut(key({ code: 'Tab', ctrlKey: true }))).toEqual({ step: 1 })
    expect(sessionShortcut(key({ code: 'Tab', ctrlKey: true, shiftKey: true }))).toEqual({
      step: -1
    })
  })

  it('AltGr continua digitando', () => {
    expect(sessionShortcut(key({ code: 'Digit2', altKey: true, ctrlKey: true }))).toBeNull()
    expect(
      sessionShortcut(key({ code: 'Digit2', altKey: true, modifierAltGraph: true }))
    ).toBeNull()
  })

  it('o teclado numérico com Alt fica para os códigos de caractere', () => {
    expect(sessionShortcut(key({ code: 'Numpad1', altKey: true }))).toBeNull()
  })

  it('no macOS, Option que digita um símbolo continua digitando', () => {
    const before = window.electron
    Object.assign(window, { electron: { process: { platform: 'darwin' } } })
    expect(sessionShortcut(key({ code: 'Digit8', key: '{', altKey: true }))).toBeNull()
    expect(sessionShortcut(key({ code: 'Digit1', key: '¡', altKey: true }))).toEqual({ index: 0 })
    Object.assign(window, { electron: before })
  })
})
