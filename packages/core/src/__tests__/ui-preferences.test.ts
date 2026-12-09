import { describe, expect, it } from 'vitest'
import {
  DEFAULT_UI_PREFERENCES,
  NOTE_PANEL_MAX_WIDTH,
  NOTE_PANEL_MIN_WIDTH,
  normalizeUiPreferences
} from '../types'

describe('notePanelWidth em UiPreferences', () => {
  it('a faixa permitida é de 0,3 a 0,5', () => {
    expect(NOTE_PANEL_MIN_WIDTH).toBe(0.3)
    expect(NOTE_PANEL_MAX_WIDTH).toBe(0.5)
  })

  it('sem o campo, o resultado não tem a chave e os padrões não mudam', () => {
    const result = normalizeUiPreferences({ theme: 'light' })
    expect(result).not.toHaveProperty('notePanelWidth')
    expect(result).toEqual({ ...DEFAULT_UI_PREFERENCES, theme: 'light' })
    expect(DEFAULT_UI_PREFERENCES).toEqual({
      theme: 'dark',
      fontSize: 'default',
      reduceMotion: false,
      highContrast: false
    })
  })

  it('mantém um valor dentro da faixa, inclusive nas bordas', () => {
    expect(normalizeUiPreferences({ notePanelWidth: 0.4 }).notePanelWidth).toBe(0.4)
    expect(normalizeUiPreferences({ notePanelWidth: 0.3 }).notePanelWidth).toBe(0.3)
    expect(normalizeUiPreferences({ notePanelWidth: 0.5 }).notePanelWidth).toBe(0.5)
  })

  it.each([0.2, 0.9, 0, -1, NaN, Infinity, '0.4', null, {}, []])(
    'descarta %p (não limita: volta ao padrão)',
    (value) => {
      expect(normalizeUiPreferences({ notePanelWidth: value })).not.toHaveProperty('notePanelWidth')
    }
  )

  it('os quatro campos antigos seguem como antes', () => {
    expect(
      normalizeUiPreferences({
        theme: 'light',
        fontSize: 'large',
        reduceMotion: true,
        highContrast: true,
        notePanelWidth: 0.35
      })
    ).toEqual({
      theme: 'light',
      fontSize: 'large',
      reduceMotion: true,
      highContrast: true,
      notePanelWidth: 0.35
    })
  })
})
