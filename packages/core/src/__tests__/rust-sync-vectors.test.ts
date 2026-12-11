// Trava contra divergência entre o sync do TypeScript e o crate Rust `sync`, que
// está dormente ao lado dele (spec docs/specs/2026-12-11-rust-sync.md). Mudou uma
// regra de sync aqui? Este teste falha até o arquivo de vetores ser regenerado:
//   UPDATE_RUST_VECTORS=1 npm test -w @sagyou/core -- rust-sync-vectors
// e aí o `cargo test` mostra se o Rust ainda concorda. Ajuste os dois no mesmo PR.
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { buildRustSyncVectors } from '../../scripts/gen-rust-sync-vectors'

const FILE = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  'crates',
  'sync',
  'tests',
  'fixtures',
  'sync-rust-vectors.json'
)

describe('vetores do crate Rust sync', () => {
  it('o arquivo commitado é o que o TypeScript gera hoje', () => {
    const generated = buildRustSyncVectors()
    if (process.env.UPDATE_RUST_VECTORS === '1') {
      writeFileSync(FILE, `${JSON.stringify(generated, null, 2)}\n`)
      return
    }
    const committed = JSON.parse(readFileSync(FILE, 'utf8'))
    expect(committed).toEqual(generated)
  })
})
