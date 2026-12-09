import { describe, it, expect } from 'vitest'
import {
  NOTE_AUTOSAVE_MS,
  NOTE_PANEL_DEFAULT,
  NOTE_PANEL_NARROW_PX,
  NOTE_PANEL_STEP,
  fractionFromPointer,
  notePanelLayout,
  resolveNotePanelFraction,
  stepFraction
} from '../../utils/notePanel'

describe('constantes do painel de notas', () => {
  it('têm os valores da spec', () => {
    expect(NOTE_PANEL_DEFAULT).toBe(0.5)
    expect(NOTE_PANEL_NARROW_PX).toBe(900)
    expect(NOTE_PANEL_STEP).toBe(0.05)
    expect(NOTE_AUTOSAVE_MS).toBe(1500)
  })
})

describe('resolveNotePanelFraction', () => {
  it('usa 0,5 quando não há valor ou ele é inválido', () => {
    expect(resolveNotePanelFraction(undefined)).toBe(0.5)
    expect(resolveNotePanelFraction(0.2)).toBe(0.5)
    expect(resolveNotePanelFraction(0.9)).toBe(0.5)
    expect(resolveNotePanelFraction(NaN)).toBe(0.5)
  })

  it('mantém um valor dentro da faixa', () => {
    expect(resolveNotePanelFraction(0.3)).toBe(0.3)
    expect(resolveNotePanelFraction(0.45)).toBe(0.45)
  })
})

describe('notePanelLayout', () => {
  it('divide a área ao meio quando não há fração salva', () => {
    expect(notePanelLayout(1200, undefined)).toEqual({ mode: 'split', panelWidth: 600 })
  })

  it('respeita a fração salva', () => {
    expect(notePanelLayout(1200, 0.3)).toEqual({ mode: 'split', panelWidth: 360 })
  })

  it('com 900 px ainda divide; com 899 px o painel ocupa tudo, ignorando a fração', () => {
    expect(notePanelLayout(900, 0.5).mode).toBe('split')
    expect(notePanelLayout(899, 0.3)).toEqual({ mode: 'full', panelWidth: 899 })
  })

  it('arredonda a largura para pixels inteiros', () => {
    expect(notePanelLayout(1001, 0.5)).toEqual({ mode: 'split', panelWidth: 501 })
  })
})

describe('fractionFromPointer', () => {
  it('converte a posição do ponteiro em fração da área, limitada a 0,3–0,5', () => {
    // O painel fica à direita: a largura vai do ponteiro até a borda direita (1100).
    expect(fractionFromPointer(100, 1000, 800)).toBe(0.3)
    expect(fractionFromPointer(100, 1000, 650)).toBe(0.45)
    expect(fractionFromPointer(100, 1000, 500)).toBe(0.5)
    expect(fractionFromPointer(100, 1000, 1050)).toBe(0.3)
  })

  it('com área sem largura volta ao padrão', () => {
    expect(fractionFromPointer(0, 0, 10)).toBe(0.5)
  })
})

describe('stepFraction', () => {
  it('anda 0,05 por vez, sem erro de ponto flutuante', () => {
    expect(stepFraction(0.4, 1)).toBe(0.45)
    expect(stepFraction(0.45, -1)).toBe(0.4)
    expect(stepFraction(0.35, 1)).toBe(0.4)
  })

  it('não passa dos limites', () => {
    expect(stepFraction(0.5, 1)).toBe(0.5)
    expect(stepFraction(0.3, -1)).toBe(0.3)
  })
})
