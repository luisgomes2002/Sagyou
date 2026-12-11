// Vetores de paridade do crate Rust `sync` (spec docs/specs/2026-12-11-rust-sync.md):
// cada valor esperado sai das funções TypeScript do core, nunca escrito à mão.
// O teste src/__tests__/rust-sync-vectors.test.ts compara o arquivo commitado
// (crates/sync/tests/fixtures/sync-rust-vectors.json) com o que isto gera, e o
// regrava com UPDATE_RUST_VECTORS=1. Sem Node aqui: é puro, como o core.
import { moneyText, transactionDetails } from '../src/money-text'
import {
  buildOutgoing,
  decodeBatch,
  packBatches,
  recordKey,
  type OutgoingRow,
  type WireRecord
} from '../src/sync/batch'
import { gzip, toBase64Url, utf8 } from '../src/sync/bytes'
import { fromRecoveryCode, toRecoveryCode } from '../src/sync/crypto'
import { encodePairCode, normalizeServerUrl, parsePairCode } from '../src/sync/engine'
import { nextHlc, parseHlc } from '../src/sync/hlc'
import { decideIncoming, parentOf, type LocalVersion, type ParentState } from '../src/sync/merge'
import {
  buildRebasedRow,
  buildSyncRows,
  captureBaseHlc,
  memoryCaptureScope,
  planSyncChanges,
  type PreviousVersion,
  type StoredVersion,
  type SyncScope
} from '../src/sync/plan'
import {
  canonicalJson,
  extractDataRecords,
  extractMemoryRecords,
  hashPayload,
  type SyncKind,
  type SyncRecord
} from '../src/sync/records'
import type { AiMemory } from '../src/memory'

const UNDEFINED = '__undefined__'
const T = '2026-12-11T12:00:00.000Z'
const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** f64 → 16 hex (big-endian), the only lossless way to carry -0, NaN and ±∞ in JSON. */
function bits(n: number): string {
  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, n)
  return hex(new Uint8Array(view.buffer))
}

function caught(fn: () => unknown): string {
  try {
    fn()
    return 'ok'
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

function recoveryError(message: string): string {
  if (message.includes('length')) return 'length'
  if (message.includes('character')) return 'character'
  if (message.includes('checksum')) return 'checksum'
  if (message.includes('url')) return 'url'
  throw new Error(`erro inesperado do código de recuperação: ${message}`)
}

function serverUrlError(message: string): string {
  if (message === 'URL do servidor inválida.') return 'invalid'
  if (message === 'A URL do servidor precisa começar com https://.') return 'https'
  throw new Error(`erro inesperado da URL: ${message}`)
}

const rec = (kind: SyncKind, id: string, payload: Record<string, unknown>): SyncRecord => ({
  kind,
  id,
  payload,
  hash: hashPayload(payload)
})

// ── Número e texto do JavaScript ─────────────────────────────────────────────

const NUMBERS = [
  0,
  -0,
  1,
  -1,
  0.1,
  0.2,
  0.30000000000000004,
  1 / 3,
  2 / 3,
  100,
  1500.5,
  123.456,
  1e21,
  1e20,
  1e-6,
  1e-7,
  1.5e-7,
  123456789012345680000,
  2 ** 53,
  2 ** 53 + 2,
  -(2 ** 31),
  5e-324,
  1.7976931348623157e308,
  NaN,
  Infinity,
  -Infinity,
  0.000001234,
  12345678.9
]

const JS_STRING_VALUES: unknown[] = [
  'texto',
  '',
  42,
  1.5,
  -0,
  1e21,
  null,
  UNDEFINED,
  true,
  false,
  { a: 1 },
  [],
  [1, 'a', null, [2, 3]],
  [UNDEFINED]
]

const MONEY_INPUTS: unknown[] = [
  0,
  -0,
  1500.5,
  0.1,
  1e21,
  1e-7,
  NaN,
  Infinity,
  2 ** 53 + 1,
  '1500.50',
  ' 1.50 ',
  '\uFEFF12\u00A0',
  '\t\n7\r',
  '',
  '  ',
  '-0',
  '+3',
  '.5',
  '5.',
  '1e3',
  '1E3',
  '1e400',
  '-1e400',
  '0x10',
  '0X1f',
  '0o7',
  '0b11',
  '-0x10',
  '0x',
  '0x100000700d005080000000000000000030001',
  '0b' + '1'.repeat(60),
  '0o' + '7'.repeat(30),
  '0x' + 'f'.repeat(40),
  '0x' + 'f'.repeat(300),
  '0x0000',
  '0b0',
  '0x20000000000001',
  '0x20000000000003',
  '0x1fffffffffffff8',
  '0x1fffffffffffffc',
  '0x20000000000000800',
  '0x20000000000000801',
  'Infinity',
  '-Infinity',
  '+Infinity',
  'infinity',
  'NaN',
  '1_000',
  '1,5',
  '1.000,50',
  '00012',
  '1.2.3',
  'abc',
  null,
  true,
  false,
  { valor: 1 },
  [1]
]

const DETAILS_INPUTS: unknown[] = [
  [
    { id: 'd1', description: 'Mercado', amount: '10.5', category: '  Comida ', date: '2026-12-01' },
    { id: 'd2', description: 'Sem data', amount: 3, date: '2026-13' },
    { id: 'd3', description: 'Ligado', amount: '1', linkedTransactionId: 'tx9' },
    { id: 'd4', description: 'Vazio', amount: '2', linkedTransactionId: '', category: '   ' },
    { description: 'Sem id', amount: '1' },
    { id: 'd5', amount: '1' },
    'não é objeto'
  ],
  JSON.stringify([{ id: 'j1', description: 'Do texto', amount: 7 }]),
  'não é JSON',
  '{"id":"x"}',
  null,
  { id: 'objeto' }
]

// ── JSON canônico ────────────────────────────────────────────────────────────

const CANONICAL_VALUES: Record<string, unknown>[] = [
  { b: 1, a: 'x', c: [3, 2, 1] },
  { ｚ: 1, '😀': 2, é: 3, e: 4, E: 5, _: 6, '1': 7, '10': 8, '9': 9 },
  { texto: 'aspas " barra \\ controle \u001f e \u0007 sep \u2028 del \u007f tab \t nl \n' },
  { grande: 2 ** 53 + 2, frac: 0.1, exp: 1e21, mini: 1e-7, neg: -1500.25, int: 12 },
  { aninhado: { z: { y: [{ b: 2, a: 1 }] } }, vazio: {}, lista: [] },
  { updatedAt: T, id: 'u', createdAt: T },
  { nulo: null, verdade: true, falso: false, emoji: 'ação 🚀 日本語' }
]

// ── Extração de registros ────────────────────────────────────────────────────

const EXTRACT_SOURCE = {
  projects: [
    {
      id: 'p1',
      name: 'Projeto — 🚀',
      description: '',
      color: '#6366f1',
      order: 0,
      createdAt: T,
      updatedAt: T,
      archivedAt: null,
      columns: [
        { id: 'c1', name: 'Backlog', order: 0 },
        { id: 'c2', name: 'Done', order: 1, color: '' }
      ],
      links: [{ id: 'l1', label: 'Repo', url: 'https://exemplo.dev' }],
      codePaths: [{ id: 'cp1', path: 'C:/nunca/vai' }]
    },
    { name: 'Sem id', order: 1, columns: 'não é lista' },
    'não é objeto'
  ],
  tasks: [
    {
      id: 42,
      projectId: 'p1',
      columnId: 'c1',
      title: 'Id numérico',
      priority: 'high',
      tags: ['b', 'a', 'b', 3, 'ação'],
      timeSpent: 0,
      order: 1.5,
      createdAt: T,
      updatedAt: T,
      images: [{ id: 'i1', name: 'foto', ext: '.png', size: 1024, addedAt: T, dataUrl: 'x' }],
      description: false
    },
    { id: null, projectId: 'p1', title: 'Id nulo', tags: [] }
  ],
  sprints: [{ id: 's1', projectId: 'p1', name: 'Sprint', createdAt: T, closedAt: '' }],
  notes: [
    {
      id: 'n1',
      projectId: 'p1',
      content: 'nota',
      fontSize: '12',
      borderStyle: 'dotted',
      x: 10.25,
      y: -3,
      width: 200,
      height: 100,
      connections: ['n3', 'n2', 'n2'],
      taskIds: [],
      goalIds: ['g1'],
      type: 'text'
    },
    { id: 'n2', projectId: 'p1', content: '', fontSize: 'abc', borderStyle: 'dashed' },
    { id: 'n3', projectId: 'p1', fontSize: ' ', borderStyle: 'solid' }
  ],
  goals: [
    {
      id: 'g1',
      title: 'Meta',
      kind: 'outro',
      target: 10,
      entries: [{ id: 'e1', date: '2026-12-01', value: 2, label: '', createdAt: T }]
    },
    { id: 'g2', title: 'Concluir', kind: 'completion', target: 1, entries: [] }
  ],
  habits: [{ id: 'h1', name: 'Ler', completions: ['2026-12-02', '2026-12-01', '2026-12-02', 5] }],
  financialProfiles: [
    { id: 'personal', name: 'Minhas finanças', customCategories: [], savedSources: ['Nubank'] }
  ],
  lists: [
    {
      id: 'ft1',
      name: 'Conta',
      currency: 'BRL',
      profileId: 'personal',
      actualBalance: 1500.5,
      debts: [{ id: 'd1', name: 'Dívida', originalAmount: 1000, remainingAmount: ' 250.00 ' }],
      transactions: [
        {
          id: 'tx1',
          description: 'Fatura',
          amount: '0x10',
          type: 'expense',
          date: '2026-12-01',
          details: JSON.stringify([{ id: 'dt1', description: 'Item', amount: '1.50' }]),
          fromShopping: false,
          audit: []
        },
        { id: 'tx2', description: 'Legado', amount: 99.99, type: 'income', details: 'lixo' }
      ],
      items: [
        { id: 'it1', name: 'Café', qty: 2.5, price: '', done: true },
        { id: 'it2', name: 'Pão', qty: 1, price: '7,50' }
      ],
      goals: [
        { id: 'fg1', name: 'Reserva', targetAmount: '1e3', targetMonth: 12, targetYear: 2027 }
      ],
      yieldSources: [{ id: 'ys1', name: 'CDB', createdAt: T }],
      yieldEntries: [{ id: 'ye1', sourceId: 'ys1', date: '2026-12-01', amount: 'Infinity' }]
    }
  ],
  files: [{ id: 'f1', name: 'doc', ext: '.pdf', size: 0, projectId: null }],
  timeBlocks: [
    {
      id: 'tb1',
      date: '2026-12-11',
      startTime: '09:00',
      endTime: '10:00',
      borderStyle: 'x',
      order: 0
    }
  ],
  routines: [{ id: 'r1', title: 'Rotina', daysOfWeek: [1, 3, 5], active: false }]
}

const MEMORIES: AiMemory[] = [
  {
    id: 'm1',
    projectId: null,
    type: 'decisao' as AiMemory['type'],
    title: 'Decisão',
    body: 'Corpo com ação',
    tags: ['z', 'a', 'z'],
    pinned: false,
    source: 'agent' as AiMemory['source'],
    createdAt: T,
    updatedAt: T,
    lastAccessedAt: T,
    accessCount: 7,
    archivedAt: null
  },
  {
    id: 'm2',
    projectId: 'p1',
    type: 'handoff' as AiMemory['type'],
    title: 'Arquivada',
    body: 'Texto',
    tags: [],
    pinned: true,
    source: 'user' as AiMemory['source'],
    createdAt: T,
    updatedAt: T,
    lastAccessedAt: T,
    accessCount: 1,
    archivedAt: T
  }
]

// Uma linha de cada tipo com TODOS os campos que o records.ts lê preenchidos: o teste
// rust-sync-vectors.test.ts falha se o records.ts ler um campo que nenhum vetor traz.
const FULL_SOURCE = {
  projects: [
    {
      id: 'fp1',
      name: 'Completo',
      description: 'Descrição',
      color: '#10b981',
      order: 2,
      archivedAt: T,
      createdAt: T,
      updatedAt: T,
      columns: [{ id: 'fc1', name: 'Doing', order: 1, color: '#f59e0b' }],
      links: [{ id: 'fl1', label: 'Docs', url: 'https://exemplo.dev/docs' }]
    }
  ],
  tasks: [
    {
      id: 'ft1',
      projectId: 'fp1',
      columnId: 'fc1',
      title: 'Tarefa',
      description: 'Texto',
      priority: 'medium',
      dueDate: '2026-12-31',
      sprintId: 'fs1',
      timeSpent: 90,
      order: 3,
      createdAt: T,
      updatedAt: T,
      completedAt: T,
      tags: ['x', 'a'],
      images: [{ id: 'fi1', name: 'img', ext: '.jpg', size: 10, addedAt: T }]
    }
  ],
  sprints: [{ id: 'fs1', projectId: 'fp1', name: 'S1', createdAt: T, closedAt: T }],
  notes: [
    {
      id: 'fn1',
      projectId: 'fp1',
      content: 'Nota',
      color: 'yellow',
      borderStyle: 'solid',
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      taskId: 'ft1',
      taskIds: ['ft1'],
      goalIds: ['fg1'],
      fontSize: 14,
      type: 'note',
      completedAt: T,
      createdAt: T,
      updatedAt: T,
      connections: ['fn2']
    }
  ],
  goals: [
    {
      id: 'fg1',
      title: 'Meta',
      kind: 'quantity',
      target: 5,
      unit: 'km',
      color: '#ef4444',
      projectId: 'fp1',
      createdAt: T,
      updatedAt: T,
      entries: [{ id: 'fe1', date: '2026-12-01', label: 'Corrida', value: 2, createdAt: T }]
    }
  ],
  habits: [
    {
      id: 'fh1',
      name: 'Hábito',
      color: '#3b82f6',
      createdAt: T,
      updatedAt: T,
      completions: ['2026-12-01']
    }
  ],
  financialProfiles: [
    {
      id: 'fpf1',
      name: 'Perfil',
      createdAt: T,
      updatedAt: T,
      customCategories: ['Pets'],
      savedSources: ['Nubank'],
      savedCounterparties: ['Mercado']
    }
  ],
  lists: [
    {
      id: 'fft1',
      name: 'Conta',
      currency: 'JPY',
      createdAt: T,
      updatedAt: T,
      profileId: 'fpf1',
      provider: 'Banco',
      actualBalance: '1234.50',
      actualBalanceUpdatedAt: T,
      debts: [
        {
          id: 'fd1',
          name: 'Dívida',
          originalAmount: '100',
          remainingAmount: '40',
          createdAt: T,
          updatedAt: T,
          completedAt: T
        }
      ],
      transactions: [
        {
          id: 'ftx1',
          description: 'Compra',
          amount: '12.30',
          type: 'expense',
          date: '2026-12-02',
          category: 'Mercado',
          fromShopping: true,
          linkedTransactionId: 'ftx2',
          source: 'Nubank',
          details: [
            {
              id: 'fdt1',
              description: 'Item',
              amount: '5',
              category: 'x',
              date: '2026-12-02',
              linkedTransactionId: 'ftx3'
            }
          ],
          receiptFileIds: ['ff1'],
          bankReference: 'REF1',
          counterparty: 'Loja',
          createdAt: T,
          updatedAt: T,
          reconciledAt: T,
          audit: [{ at: T, field: 'amount', from: '10', to: '12.30' }],
          currencyTransferId: 'fct1',
          currencyTransferFee: '3',
          currencyTransferFeeCurrency: 'BRL',
          debtId: 'fd1'
        }
      ],
      items: [
        {
          id: 'fit1',
          name: 'Pão',
          qty: 2,
          price: '4.5',
          done: true,
          link: 'https://exemplo.dev/pao',
          linkedTransactionId: 'ftx1'
        }
      ],
      goals: [
        {
          id: 'ffg1',
          name: 'Reserva',
          targetAmount: '1000',
          targetMonth: 12,
          targetYear: 2027,
          completedAt: T,
          completionNote: 'Feito'
        }
      ],
      yieldSources: [{ id: 'fys1', name: 'CDB', createdAt: T }],
      yieldEntries: [
        { id: 'fye1', sourceId: 'fys1', date: '2026-12-01', amount: '7.25', createdAt: T }
      ]
    }
  ],
  files: [{ id: 'ff1', name: 'doc', ext: '.pdf', size: 99, createdAt: T, projectId: 'fp1' }],
  timeBlocks: [
    {
      id: 'ftb1',
      date: '2026-12-11',
      startTime: '09:00',
      endTime: '10:00',
      title: 'Bloco',
      description: 'Texto',
      taskId: 'ft1',
      habitId: 'fh1',
      type: 'task',
      color: '#8b5cf6',
      borderStyle: 'dashed',
      order: 1,
      createdAt: T,
      updatedAt: T
    }
  ],
  routines: [
    {
      id: 'fr1',
      title: 'Rotina',
      description: 'Texto',
      startTime: '07:00',
      endTime: '07:30',
      daysOfWeek: [1, 2],
      color: '#14b8a6',
      borderStyle: 'solid',
      active: true,
      createdAt: T,
      updatedAt: T
    }
  ]
}

// ── HLC ──────────────────────────────────────────────────────────────────────

const DEV = 'aabbccddeeff00112233445566778899'
const HLC_PARSE = [
  '001765454400000-0000-' + DEV,
  '001765454400000-ffff-dev',
  '001765454400000-00ff-a-b-c',
  '1765454400000-0000-dev',
  '001765454400000-FFFF-dev',
  '001765454400000-0000-',
  'lixo',
  ''
]
const HLC_NEXT: { nowMs: number; last: string | null; deviceId: string }[] = [
  { nowMs: 1765454400000, last: null, deviceId: DEV },
  { nowMs: 1765454400001, last: '001765454400000-0000-x', deviceId: DEV },
  { nowMs: 1765454400000, last: '001765454400000-0003-x', deviceId: DEV },
  { nowMs: 1765454300000, last: '001765454400000-0003-x', deviceId: DEV },
  { nowMs: 1765454400000, last: '001765454400000-fffe-x', deviceId: DEV },
  { nowMs: 1765454400000, last: '001765454400000-ffff-x', deviceId: DEV },
  { nowMs: 1765454400000, last: 'lixo', deviceId: DEV },
  { nowMs: 0, last: null, deviceId: 'd' }
]

// ── Plano ────────────────────────────────────────────────────────────────────

const A = rec('task', 'a', { id: 'a', title: 'A' })
const B = rec('task', 'b', { id: 'b', title: 'B' })
const B2 = rec('task', 'b', { id: 'b', title: 'B mudou' })
const M = rec('memory', 'm', { id: 'm', title: 'M' })
const stored = (r: SyncRecord, deleted = false): StoredVersion => ({
  kind: r.kind,
  id: r.id,
  hash: r.hash,
  deleted
})

const PLAN_CASES: { records: SyncRecord[]; stored: StoredVersion[]; scope: SyncScope }[] = [
  { records: [A, B], stored: [], scope: { kinds: ['task'], complete: true } },
  { records: [A, B2], stored: [stored(A), stored(B)], scope: { kinds: ['task'], complete: true } },
  { records: [A], stored: [stored(A), stored(B)], scope: { kinds: ['task'], complete: true } },
  { records: [A], stored: [stored(A), stored(B)], scope: { kinds: ['task'], complete: false } },
  {
    records: [A],
    stored: [stored(A), stored(B)],
    scope: { kinds: ['task'], complete: false, removedIds: [{ kind: 'task', id: 'b' }] }
  },
  { records: [A, B], stored: [stored(B, true)], scope: { kinds: ['task'], complete: true } },
  { records: [A, A, M], stored: [stored(M)], scope: { kinds: ['task'], complete: true } },
  { records: [M], stored: [stored(A)], scope: { kinds: ['memory'], complete: true } },
  {
    records: [],
    stored: [stored(A, true), stored(B)],
    scope: {
      kinds: ['task'],
      complete: false,
      removedIds: [
        { kind: 'task', id: 'a' },
        { kind: 'task', id: 'b' }
      ]
    }
  }
]

const PREVIOUS: { previous: PreviousVersion | undefined; deviceId: string; pushedSeq: number }[] = [
  { previous: undefined, deviceId: 'me', pushedSeq: 0 },
  { previous: { hlc: 'h2', baseHlc: 'h1', deviceId: 'me', seq: 5 }, deviceId: 'me', pushedSeq: 4 },
  { previous: { hlc: 'h2', baseHlc: 'h1', deviceId: 'me', seq: 5 }, deviceId: 'me', pushedSeq: 5 },
  {
    previous: { hlc: 'h2', baseHlc: null, deviceId: 'other', seq: 9 },
    deviceId: 'me',
    pushedSeq: 0
  },
  { previous: { hlc: 'h2', baseHlc: null, deviceId: 'me', seq: 3 }, deviceId: 'me', pushedSeq: 1 }
]

const STATES = [
  { maxHlc: null, maxSeq: 0 },
  { maxHlc: '001765454400000-0005-me', maxSeq: 41 },
  { maxHlc: '009999999999999-0000-me', maxSeq: 7 }
]

// ── Merge ────────────────────────────────────────────────────────────────────

const P1 = { id: 'x', title: 'um' }
const P2 = { id: 'x', title: 'dois' }
const H1 = '001765454400000-0000-a'
const H2 = '001765454400001-0000-b'
const H3 = '001765454400002-0000-a'

const INCOMING: WireRecord[] = [
  {
    kind: 'task',
    id: 'x',
    hlc: H2,
    baseHlc: H1,
    deleted: false,
    payload: { ...P1, projectId: 'p' }
  },
  { kind: 'task', id: 'x', hlc: H2, baseHlc: null, deleted: false, payload: P1 },
  { kind: 'task', id: 'x', hlc: H2, baseHlc: H1, deleted: true },
  {
    kind: 'financial_debt',
    id: 'x',
    hlc: H2,
    baseHlc: null,
    deleted: false,
    payload: { ...P1, tableId: 't' }
  },
  { kind: 'project', id: 'x', hlc: H1, baseHlc: null, deleted: false, payload: P2 },
  {
    kind: 'tipo_novo',
    id: 'x',
    hlc: H2,
    baseHlc: null,
    deleted: false,
    payload: P1
  } as unknown as WireRecord
]
const LOCALS: (LocalVersion | null)[] = [
  null,
  { hlc: H1, hash: hashPayload({ ...P1, projectId: 'p' }), deleted: false },
  { hlc: H1, hash: hashPayload(P2), deleted: false },
  { hlc: H2, hash: hashPayload(P2), deleted: false },
  { hlc: H3, hash: hashPayload(P2), deleted: false },
  { hlc: H1, hash: hashPayload(P2), deleted: true },
  { hlc: H3, hash: hashPayload(P1), deleted: false }
]
const PARENTS: ParentState[] = [
  null,
  { present: true, deleted: false },
  { present: false, deleted: false },
  { present: true, deleted: true }
]

const PARENT_PAYLOADS: [SyncKind, Record<string, unknown>][] = [
  ['project', { id: 'p' }],
  ['project_column', { projectId: 'p' }],
  ['project_link', { projectId: 'p' }],
  ['task', { projectId: 'p' }],
  ['task', { projectId: '' }],
  ['task', { projectId: 7 }],
  ['task', {}],
  ['sprint', { projectId: 'p' }],
  ['note', { projectId: 'p' }],
  ['goal', { projectId: 'p' }],
  ['goal_entry', { goalId: 'g' }],
  ['habit', {}],
  ['habit_completion', { habitId: 'h' }],
  ['financial_profile', {}],
  ['financial_table', { profileId: 'personal' }],
  ['financial_debt', { tableId: 't' }],
  ['transaction', { tableId: 't' }],
  ['shopping_item', { tableId: 't' }],
  ['financial_goal', { tableId: 't' }],
  ['yield_source', { tableId: 't' }],
  ['yield_entry', { tableId: 't' }],
  ['file', { projectId: 'p' }],
  ['file', { projectId: null }],
  ['time_block', { taskId: 't' }],
  ['routine', {}],
  ['memory', { projectId: 'p' }]
]

// ── Lote ─────────────────────────────────────────────────────────────────────

const PACK_RECIPES = [
  { n: 501, text: 'a', repeat: 1 },
  { n: 3, text: 'x', repeat: 100000 },
  { n: 1, text: 'y', repeat: 300000 },
  { n: 4, text: 'é', repeat: 40000 },
  { n: 2, text: '🚀', repeat: 50000 },
  { n: 0, text: 'a', repeat: 1 }
]

/** The same expansion the Rust test does (plan, Task 5). */
export function expandRecipe(recipe: { n: number; text: string; repeat: number }): WireRecord[] {
  return Array.from({ length: recipe.n }, (_, i) => ({
    kind: 'task' as SyncKind,
    id: `t${i}`,
    hlc: `${String(i).padStart(15, '0')}-0000-d`,
    baseHlc: null,
    deleted: false,
    payload: { id: `t${i}`, title: recipe.text.repeat(recipe.repeat) }
  }))
}

const DECODE_JSON = [
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: false, payload: P1 }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: H1, deleted: true }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'tipo_novo', id: 'a', hlc: H1, baseHlc: null, deleted: false, payload: {} }]
  }),
  JSON.stringify({ v: 1, records: [] }),
  JSON.stringify({ v: 2, records: [] }),
  JSON.stringify({ records: [] }),
  JSON.stringify({ v: '1', records: [] }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, deleted: false, payload: P1 }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: true, payload: P1 }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: false, payload: [1] }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: false, payload: null }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: false }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 1, hlc: H1, baseHlc: null, deleted: false, payload: P1 }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: 5, deleted: false, payload: P1 }]
  }),
  JSON.stringify({
    v: 1,
    records: [{ kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: 'false', payload: P1 }]
  }),
  JSON.stringify({ v: 1, records: {} }),
  JSON.stringify([1]),
  'null',
  // Emoji cortado ao meio: JSON válido no JavaScript, impossível numa String do Rust. O
  // texto vai escapado (a barra e o u são caracteres) para o arquivo continuar legível.
  '{"v":1,"records":[{"kind":"task","id":"a","hlc":"h","baseHlc":null,"deleted":false,"payload":{"t":"Deploy \\ud83d"}}]}'
]

// ── Códigos ──────────────────────────────────────────────────────────────────

const KEY = Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 0xff)
const URL = 'https://sagyou-sync.exemplo.workers.dev'

function recoveryTexts(): string[] {
  const good = toRecoveryCode(KEY, URL)
  const [line] = good.split('\n')
  const chars = line.replace(/-/g, '')
  const swapped = (chars[0] === 'A' ? 'B' : 'A') + chars.slice(1)
  return [
    good,
    good.toLowerCase().replace(URL.toLowerCase(), URL),
    `\uFEFF  ${line.replace(/-/g, ' - ')}  \r\n  ${URL}  \u00A0`,
    `${chars}\n${URL}`,
    `${chars}\n\n${URL}`,
    `${swapped}\n${URL}`,
    `${chars.slice(0, -1)}1\n${URL}`,
    `${chars.slice(0, -1)}\n${URL}`,
    `${chars.slice(0, -2)}😀\n${URL}`,
    `${chars.slice(0, -1)}😀\n${URL}`,
    `${line}\nhttp://localhost:8787`,
    `${line}\n`,
    `${line}\nhttps://exemplo.dev/a b`,
    `${line}\nhttps://`,
    ''
  ]
}

function pairTexts(): string[] {
  const invite = 'abcdefghijklmnopqrstuvwxyzABCDEF0123456789_-'
  const enc = (url: string | Uint8Array, key: Uint8Array = KEY, inv = invite): string =>
    [
      'sagyou-sync',
      '1',
      toBase64Url(typeof url === 'string' ? utf8(url) : url),
      toBase64Url(key),
      inv
    ].join(':')
  const bad = new Uint8Array([...utf8('https://exemplo.dev/'), 0xff, 0x41])
  return [
    encodePairCode(URL, KEY, invite),
    `  ${encodePairCode(URL, KEY, invite)} \n`,
    enc('https://Exemplo.DEV:443/caminho//'),
    enc('http://localhost:8787/'),
    enc('http://127.0.0.1'),
    enc('http://exemplo.dev'),
    enc('https://u:p@exemplo.dev'),
    enc('https://exemplo.dev/?q=1'),
    enc('https://café.dev/ç'),
    enc(bad),
    enc(URL, KEY.slice(0, 31)),
    enc(URL, KEY, 'curto'),
    enc(URL, KEY, 'a'.repeat(129)),
    enc(URL, KEY, 'com espaço aqui!!'),
    encodePairCode(URL, KEY, invite).replace('sagyou-sync:1', 'sagyou-sync:2'),
    encodePairCode(URL, KEY, invite) + ':extra',
    'nada'
  ]
}

const SERVER_URLS = [
  'https://a.dev',
  'https://a.dev/',
  'https://a.dev/x//',
  ' https://A.DEV:443/p/ ',
  'https://a.dev:8443/p',
  'http://localhost:8787/',
  'http://127.0.0.1',
  'http://a.dev',
  'https://u:p@a.dev',
  'https://a.dev/?q',
  'https://a.dev/#h',
  'https://café.dev',
  'https://a.dev/ç espaço',
  'ftp://a.dev',
  'nada',
  ''
]

// ── Montagem ─────────────────────────────────────────────────────────────────

export interface RustSyncVectors {
  [section: string]: unknown
}

const asJson = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const jsValue = (v: unknown): unknown =>
  v === UNDEFINED ? undefined : Array.isArray(v) ? v.map(jsValue) : v

export function buildRustSyncVectors(): RustSyncVectors {
  return asJson({
    generatedFrom: 'packages/core/scripts/gen-rust-sync-vectors.ts',
    jsNumberToString: NUMBERS.map((n) => ({ bits: bits(n), text: String(n) })),
    jsString: JS_STRING_VALUES.map((value) => ({ value, text: String(jsValue(value)) })),
    moneyText: MONEY_INPUTS.map((input) => ({ input, text: moneyText(input) })),
    transactionDetails: DETAILS_INPUTS.map((input) => ({
      input,
      details: transactionDetails(input)
    })),
    canonical: CANONICAL_VALUES.map((value) => ({
      value,
      canonical: canonicalJson(value),
      hash: hashPayload(value)
    })),
    extract: { source: EXTRACT_SOURCE, records: extractDataRecords(EXTRACT_SOURCE) },
    extractFull: { source: FULL_SOURCE, records: extractDataRecords(FULL_SOURCE) },
    memories: { input: MEMORIES, records: extractMemoryRecords(MEMORIES) },
    hlc: {
      parse: HLC_PARSE.map((hlc) => ({ hlc, parsed: parseHlc(hlc) })),
      next: HLC_NEXT.map((c) => ({ ...c, next: nextHlc(c.nowMs, c.last, c.deviceId) }))
    },
    plan: {
      planSyncChanges: PLAN_CASES.map((c) => ({
        ...c,
        plan: planSyncChanges(c.records, c.stored, c.scope)
      })),
      buildSyncRows: PLAN_CASES.flatMap((c) =>
        STATES.map((state) => {
          const plan = planSyncChanges(c.records, c.stored, c.scope)
          return {
            plan,
            state,
            deviceId: 'me',
            nowMs: 1765454400000,
            rows: buildSyncRows(plan, state, 'me', 1765454400000)
          }
        })
      ),
      captureBaseHlc: PREVIOUS.map((c) => ({
        ...c,
        base: captureBaseHlc(c.previous, c.deviceId, c.pushedSeq)
      })),
      buildRebasedRow: STATES.flatMap((state) =>
        [H1, H3].map((baseHlc) => {
          const current = { kind: 'financial_debt' as SyncKind, id: 'd', hash: 'h', deleted: false }
          return {
            current,
            baseHlc,
            state,
            deviceId: 'me',
            nowMs: 1765454400000,
            row: buildRebasedRow(current, baseHlc, state, 'me', 1765454400000)
          }
        })
      ),
      memoryCaptureScope: (['upsert', 'archive', 'delete', 'replace', 'scrub'] as const).map(
        (op) => ({
          op,
          ids: ['m1', 'm2'],
          scope: memoryCaptureScope(op, ['m1', 'm2'])
        })
      )
    },
    batch: {
      buildOutgoing: [
        (() => {
          const rows: OutgoingRow[] = [
            { kind: 'task', id: 'b', hlc: H2, baseHlc: H1, deleted: false, seq: 3 },
            { kind: 'task', id: 'a', hlc: H1, baseHlc: null, deleted: false, seq: 1 },
            { kind: 'task', id: 'gone', hlc: H3, baseHlc: H2, deleted: false, seq: 2 },
            { kind: 'memory', id: 'm', hlc: H3, baseHlc: null, deleted: true, seq: 4 }
          ]
          const current = new Map<string, SyncRecord>([
            [recordKey('task', 'a'), A],
            [recordKey('task', 'b'), B2],
            [recordKey('memory', 'm'), M]
          ])
          return { rows, current: [...current], wire: buildOutgoing(rows, current) }
        })()
      ],
      packBatches: PACK_RECIPES.map((recipe) => ({
        recipe,
        sizes: packBatches(expandRecipe(recipe)).map((b) => [b.records.length, b.bytes])
      })),
      decode: DECODE_JSON.map((json) => {
        // O TypeScript aceita; o Rust recusa (divergência conhecida, ver tests/paridade.rs).
        if (json.includes(String.raw`\ud83d`)) return { json, divergence: 'surrogate-solto' }
        try {
          return { json, ok: decodeBatch(gzip(json)) }
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e)
          return {
            json,
            error: message.startsWith('unsupported sync batch version') ? 'version' : 'invalid'
          }
        }
      })
    },
    merge: {
      decide: INCOMING.flatMap((incoming) =>
        LOCALS.flatMap((local) =>
          PARENTS.map((parent) => ({
            incoming,
            local,
            parent,
            decision: decideIncoming(incoming, local, parent)
          }))
        )
      ),
      parentOf: PARENT_PAYLOADS.flatMap(([kind, payload]) =>
        [false, true].map((deleted) => {
          const record: WireRecord = deleted
            ? { kind, id: 'r', hlc: H1, baseHlc: null, deleted }
            : { kind, id: 'r', hlc: H1, baseHlc: null, deleted, payload }
          return { record, parent: parentOf(record) }
        })
      )
    },
    codes: {
      recovery: recoveryTexts().map((text) => {
        const result = caught(() => fromRecoveryCode(text))
        if (result !== 'ok') return { text, error: recoveryError(result) }
        const { key, url } = fromRecoveryCode(text)
        return { text, ok: { keyHex: hex(key), url } }
      }),
      pair: pairTexts().map((text) => {
        const result = caught(() => parsePairCode(text))
        if (result !== 'ok') {
          if (result !== 'Código de pareamento inválido.')
            throw new Error(`erro inesperado: ${result}`)
          return { text, error: 'invalid' }
        }
        const { url, syncKey, invite } = parsePairCode(text)
        return { text, ok: { url, keyHex: hex(syncKey), invite } }
      }),
      serverUrl: SERVER_URLS.map((input) => {
        const result = caught(() => normalizeServerUrl(input))
        return result === 'ok'
          ? { input, ok: normalizeServerUrl(input) }
          : { input, error: serverUrlError(result) }
      })
    }
  })
}
