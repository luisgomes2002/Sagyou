/** @vitest-environment node */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const css = readFileSync(join(__dirname, '../../index.css'), 'utf-8').replace(/\r\n/g, '\n')
const fleet = [
  'components/ai/FleetView.tsx',
  'components/ai/fleet/Workspaces.tsx',
  'components/ai/fleet/ServerTerminal.tsx',
  'components/ai/fleet/Inspector.tsx'
]
  .map((file) => readFileSync(join(__dirname, '../..', file), 'utf-8'))
  .join('\n')

describe('tema claro nas Sessões de código', () => {
  it('as superfícies em volta do terminal seguem o tema', () => {
    for (const color of ['#0f0f13', '#131317']) expect(fleet).not.toContain(`bg-[${color}]`)
  })

  it('os textos claros novos ficam escuros no tema claro', () => {
    expect(css).toContain("html[data-theme='light'] [class*='text-[#ededed]']")
    expect(css).toContain("html[data-theme='light'] [class*='text-[#8a8a92]']")
  })

  it('um fundo só de hover não fica ligado o tempo todo', () => {
    // Matches the class as a token, so `hover:bg-[#222227]` is left to the hover rule.
    expect(css).toContain("html[data-theme='light'] [class~='bg-[#222227]']")
    expect(css).not.toContain("html[data-theme='light'] [class*='bg-[#222227]']")
    expect(css).toContain("html[data-theme='light'] [class~='hover:bg-[#222227]']:hover")
  })
})

describe('foco', () => {
  it('um anel do componente não soma com o contorno global', () => {
    const rule = css.slice(css.indexOf("[class*='focus-visible:ring-']:focus-visible"))
    expect(rule.slice(0, rule.indexOf('}'))).toContain('outline: none !important;')
  })
})
