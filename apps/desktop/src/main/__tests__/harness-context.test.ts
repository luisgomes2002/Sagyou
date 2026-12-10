// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import {
  createHarnessContextReader,
  type HarnessContextRun
} from '../modules/agent/harness-context'

let home: string
let cwd: string
let file: string
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'sagyou-context-'))
  cwd = join(home, 'wt')
  const dir = join(home, '.claude', 'projects', resolve(cwd).replace(/[^a-zA-Z0-9]/g, '-'))
  mkdirSync(dir, { recursive: true })
  file = join(dir, 'session.jsonl')
})
afterEach(() => rmSync(home, { recursive: true, force: true }))

const line = (value: unknown): string => `${JSON.stringify(value)}\n`
const attachment = (value: unknown): string => line({ type: 'attachment', attachment: value })
const tool = (id: string, name: string, input: unknown): string =>
  line({
    type: 'assistant',
    message: { content: [{ type: 'tool_use', id, name, input }] }
  })

const run = (harness: 'claude-code' | 'codex' | 'opencode' = 'claude-code'): HarnessContextRun => ({
  id: 'run-1',
  harness,
  cwd,
  startedAt: Date.now() - 1000
})

const transcript = (): string =>
  attachment({
    type: 'instructions',
    files: [
      { path: join(cwd, 'CLAUDE.md'), type: 'Project', content: 'SEGREDO DO PROJETO' },
      { path: join(home, '.claude', 'CLAUDE.md'), type: 'User', content: 'SEGREDO GLOBAL' }
    ]
  }) +
  attachment({ type: 'skill_listing', names: ['revisar', 'publicar'], skillCount: 2 }) +
  attachment({ type: 'mcp_instructions_delta', addedNames: ['claude.ai Google Drive'] }) +
  attachment({
    type: 'deferred_tools_delta',
    addedNames: ['WebSearch', 'mcp__sagyou__read_tasks']
  }) +
  line({ type: 'user', message: { content: 'SEGREDO PEDIDO' } }) +
  tool('t1', 'Read', { file_path: join(cwd, 'docs', 'plano.md') }) +
  tool('t2', 'Read', { file_path: join(cwd, 'src', 'a.ts') }) +
  tool('t3', 'Skill', { skill: 'revisar', args: 'SEGREDO ARGUMENTO' }) +
  tool('t4', 'mcp__sagyou__read_tasks', { projectId: 'SEGREDO ID' }) +
  tool('t5', 'mcp__sagyou__create_note', {}) +
  tool('t5', 'mcp__sagyou__create_note', {})

describe('harness context (Claude Code)', () => {
  it('lê do registro os .md, as skills e o MCP', () => {
    writeFileSync(file, transcript())
    expect(createHarnessContextReader(home).read(run())).toEqual({
      support: 'full',
      context: {
        instructions: ['CLAUDE.md', '~/.claude/CLAUDE.md'],
        mdRead: ['docs/plano.md'],
        skillsAvailable: 2,
        skillsUsed: ['revisar'],
        mcpServers: [
          { name: 'claude_ai_Google_Drive', calls: 0 },
          { name: 'sagyou', calls: 2 }
        ]
      }
    })
  })

  it('nunca devolve conteúdo, texto de mensagem nem argumentos', () => {
    writeFileSync(file, transcript())
    expect(JSON.stringify(createHarnessContextReader(home).read(run()))).not.toContain('SEGREDO')
  })

  it('continua de onde parou, com a linha cortada lida na passada seguinte', () => {
    const next = tool('t9', 'Read', { file_path: join(cwd, 'novo.md') })
    writeFileSync(file, transcript() + next.slice(0, 20))
    const reader = createHarnessContextReader(home)
    expect(reader.read(run())).toMatchObject({ context: { mdRead: ['docs/plano.md'] } })
    appendFileSync(file, next.slice(20))
    expect(reader.read(run())).toMatchObject({
      context: {
        mdRead: ['docs/plano.md', 'novo.md'],
        mcpServers: [{ calls: 0 }, { name: 'sagyou', calls: 2 }]
      }
    })
  })

  it('pula linha inválida', () => {
    writeFileSync(file, 'isto não é json\n' + tool('t1', 'Skill', { skill: 'x' }))
    expect(createHarnessContextReader(home).read(run())).toMatchObject({
      context: { skillsUsed: ['x'] }
    })
  })

  it('sem registro ainda: contexto nulo', () => {
    expect(createHarnessContextReader(home).read(run())).toEqual({
      support: 'full',
      context: null
    })
  })

  it('registro de formato desconhecido: ilegível', () => {
    writeFileSync(file, line({ kind: 'outro', data: 1 }))
    expect(createHarnessContextReader(home).read(run())).toEqual({
      support: 'full',
      context: null,
      unreadable: true
    })
  })
})

describe('harness context (outros)', () => {
  it('Codex só o modelo, OpenCode nada', () => {
    const reader = createHarnessContextReader(home)
    expect(reader.read(run('codex'))).toEqual({ support: 'model-only' })
    expect(reader.read(run('opencode'))).toEqual({ support: 'none' })
  })
})
