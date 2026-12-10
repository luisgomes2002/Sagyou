import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { Inspector } from '../../components/ai/fleet/Inspector'
import type { CodeAgentRunUI } from '../../components/ai/fleet/useCodeAgentRuns'

const run = (harness: string): CodeAgentRunUI =>
  ({
    id: 'run-1',
    harness,
    dir: '/code',
    model: 'x',
    startedAt: Date.now(),
    localInstructions: ['CLAUDE.md'],
    localSkills: []
  }) as unknown as CodeAgentRunUI

let context: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.useFakeTimers()
  context = vi.fn()
  window.electronAPI ??= {} as never
  window.electronAPI.ai ??= {} as never
  window.electronAPI.ai.codeAgent = { context } as never
})
afterEach(() => vi.useRealTimers())

const show = async (harness = 'claude-code'): Promise<ReturnType<typeof render>> => {
  const view = render(<Inspector run={run(harness)} projectName="Sagyou" />)
  await act(async () => {})
  return view
}
const fact = (label: string): string =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling!.textContent ?? ''

describe('Inspector, contexto ao vivo', () => {
  it('antes da primeira resposta', async () => {
    context.mockResolvedValue({ support: 'full', context: null })
    await show()
    for (const label of ['Instruções carregadas', 'Markdown lidos', 'Skills', 'MCP'])
      expect(fact(label)).toBe('aguardando a primeira resposta')
  })

  it('atualiza aos poucos, só enquanto está na tela', async () => {
    context.mockResolvedValue({ support: 'full', context: null })
    const view = await show()
    context.mockResolvedValue({
      support: 'full',
      context: {
        instructions: ['CLAUDE.md', '~/.claude/CLAUDE.md'],
        mdRead: ['docs/plano.md'],
        skillsAvailable: 39,
        skillsUsed: ['revisar'],
        mcpServers: [{ name: 'sagyou', calls: 2 }]
      }
    })
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(fact('Instruções carregadas')).toBe('CLAUDE.md~/.claude/CLAUDE.md')
    expect(fact('Markdown lidos')).toBe('docs/plano.md')
    expect(fact('Skills')).toBe('39 disponíveisusadas: revisar')
    expect(fact('MCP')).toBe('sagyou · 2 chamadas')

    const calls = context.mock.calls.length
    view.unmount()
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(context.mock.calls.length).toBe(calls)
  })

  it('nada ainda', async () => {
    context.mockResolvedValue({
      support: 'full',
      context: {
        instructions: [],
        mdRead: [],
        skillsAvailable: null,
        skillsUsed: [],
        mcpServers: [{ name: 'sagyou', calls: 1 }]
      }
    })
    await show()
    expect(fact('Markdown lidos')).toBe('nenhum ainda')
    expect(fact('MCP')).toBe('sagyou · 1 chamada')
  })

  it('registro ilegível', async () => {
    context.mockResolvedValue({ support: 'full', context: null, unreadable: true })
    await show()
    expect(fact('Markdown lidos')).toBe('não informado')
  })

  it('Codex diz que não registra e mantém o que foi detectado na pasta', async () => {
    context.mockResolvedValue({ support: 'model-only' })
    await show('codex')
    expect(fact('Markdown lidos')).toBe('O Codex não registra isso de forma legível.')
    expect(fact('Instruções locais')).toBe('CLAUDE.md')
  })

  it('OpenCode não informa', async () => {
    context.mockResolvedValue({ support: 'none' })
    await show('opencode')
    expect(fact('MCP')).toBe('não informado pelo harness')
  })
})
