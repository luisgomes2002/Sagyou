// @vitest-environment node
//
// Um script com shebang (`#!/usr/bin/env node`) precisa de fim de linha LF no
// checkout: com o CRLF que o Windows põe (core.autocrlf) a primeira linha vira
// `node\r`, o parse do Vite falha ("Invalid or unexpected token") e o shell não acha
// o interpretador. O `.gitattributes` força LF; este teste cobre todo script novo.
import { execFileSync } from 'child_process'
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')

const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

describe('scripts com shebang', () => {
  const scripts = git('ls-files', '-z')
    .split('\0')
    .filter((f) => /\.(sh|mjs|cjs|js|py)$/.test(f) && !f.includes('node_modules'))
    .filter((f) => readFileSync(join(ROOT, f), 'utf8').startsWith('#!'))

  it('existem (o esp32-sim e o run.sh da transparência)', () => {
    expect(scripts).toContain('sync-server/scripts/esp32-sim.mjs')
    expect(scripts).toContain('apps/desktop/scripts/transparency-check/run.sh')
  })

  it('o .gitattributes manda LF em todos', () => {
    const sem = scripts.filter((f) => !/\beol: lf\b/.test(git('check-attr', 'eol', '--', f)))
    expect(sem).toEqual([])
  })
})
