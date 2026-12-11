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

// A trava só vale se os vetores exercitam todo campo que o records.ts lê: um campo
// novo no TypeScript (ou um esquecido no Rust) sem vetor passaria despercebido.
describe('cobertura dos vetores', () => {
  // Chaves de contêiner da fonte (o app guarda os filhos dentro do pai); não são campos do payload.
  const CONTAINERS = new Set([
    'columns',
    'links',
    'entries',
    'debts',
    'transactions',
    'items',
    'goals',
    'yieldSources',
    'yieldEntries',
    'completions'
  ])

  function payloadKeys(value: unknown, into: Set<string>): void {
    if (Array.isArray(value)) value.forEach((v) => payloadKeys(v, into))
    else if (value && typeof value === 'object')
      for (const [k, v] of Object.entries(value)) {
        into.add(k)
        payloadKeys(v, into)
      }
  }

  it('todo campo lido pelo records.ts aparece no payload de algum vetor', () => {
    const source = readFileSync(join(__dirname, '..', 'sync', 'records.ts'), 'utf8')
    const lidos = new Set(
      [...source.matchAll(/\b(?:p|c|l|t|i|s|n|g|e|h|fp|ft|d|tx|fg|ys|ye|f|tb|r|m)\.([A-Za-z]+)\b/g)]
        .map((m) => m[1])
        .filter((k) => !CONTAINERS.has(k))
    )
    expect(lidos.size).toBeGreaterThan(80)

    const vetores = buildRustSyncVectors() as Record<string, { records: unknown[] }>
    const presentes = new Set<string>()
    for (const registros of [
      vetores.extract.records,
      vetores.extractFull.records,
      vetores.memories.records
    ])
      for (const r of registros as { payload: unknown }[]) payloadKeys(r.payload, presentes)

    const faltando = [...lidos].filter((k) => !presentes.has(k)).sort()
    expect(faltando).toEqual([])
  })
})
