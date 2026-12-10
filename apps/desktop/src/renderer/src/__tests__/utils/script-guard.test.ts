/** @vitest-environment node */
// The plain terminal (spec 2026-12-09-terminal-fleet) puts a shell one IPC call away
// from the renderer, so a script injected into the page would reach it. These two
// rules are what keep a page script from existing in the first place.
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const renderer = join(__dirname, '../../..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === '__tests__' || name === 'node_modules') return []
    if (statSync(path).isDirectory()) return sources(path)
    return /\.(tsx?|jsx?)$/.test(name) ? [path] : []
  })
}

describe('nenhum script de fora na tela', () => {
  it('a CSP só aceita os scripts do próprio app', () => {
    const html = readFileSync(join(renderer, 'index.html'), 'utf-8')
    const csp = html.match(/content="([^"]*script-src[^"]*)"/)?.[1] ?? ''
    expect(csp).toContain("script-src 'self'")
    expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline/)
  })

  it('nenhum componente injeta HTML cru', () => {
    const offenders = sources(join(renderer, 'src')).filter((file) =>
      readFileSync(file, 'utf-8').includes('dangerouslySetInnerHTML')
    )
    expect(offenders).toEqual([])
  })
})
