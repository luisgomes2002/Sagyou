/** @vitest-environment node */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const css = readFileSync(join(__dirname, '../../index.css'), 'utf-8').replace(/\r\n/g, '\n')

describe('destaque de foco', () => {
  it('é uma linha fina e neutra, em todo o app', () => {
    expect(css).toContain(':focus-visible {\n  outline: 1px solid var(--focus-quiet);')
    // The purple outline is left only in the high contrast rule.
    expect(css.split('outline: 3px solid #8b5cf6')).toHaveLength(2)
  })

  it('continua forte só com Alto contraste ligado', () => {
    expect(css).toContain("html[data-high-contrast='true'] :focus-visible {\n  outline: 3px solid")
  })

  it('não aparece na área do terminal', () => {
    expect(css).toContain('.terminal-surface textarea:focus-visible {\n  outline: none;')
  })
})
