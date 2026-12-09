// Edições ainda não gravadas (texto do painel de notas, na espera do salvamento
// automático) entram em todo salvamento da store: bloqueio, fechamento e MCP.
import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('../../services/ElectronStorage', () => {
  return {
    ElectronStorage: vi.fn(function ElectronStorage(this: Record<string, unknown>) {
      this.load = vi.fn().mockResolvedValue({})
      this.save = vi.fn().mockResolvedValue(undefined)
      this.exportBackup = vi.fn().mockResolvedValue({ success: true })
      this.autoSaveBackup = vi.fn().mockResolvedValue({ success: true })
      this.commitBackupBlobs = vi.fn().mockResolvedValue({ success: true })
      this.importBackup = vi.fn().mockResolvedValue({ success: false, cancelled: true })
      this.importAIJson = vi.fn().mockResolvedValue({ success: false, cancelled: true })
      this.loadMemories = vi.fn().mockResolvedValue([])
      this.replaceMemories = vi.fn().mockResolvedValue(undefined)
      this.rebuildSearchIndex = vi.fn().mockResolvedValue(undefined)
    })
  }
})

import { flushPendingEdits, registerPendingEdit } from '../../services/pendingEdits'
import { useKanbanStore } from '../../store/kanban'
import { ElectronStorage } from '../../services/ElectronStorage'
import type { StickyNote } from '@sagyou/core/types'

function saveMock(): ReturnType<typeof vi.fn> {
  return (
    vi.mocked(ElectronStorage).mock.instances[0] as unknown as { save: ReturnType<typeof vi.fn> }
  ).save
}

const note: StickyNote = {
  id: 'n1',
  projectId: 'p1',
  content: 'antigo',
  color: '#fef08a',
  x: 10,
  y: 20,
  width: 200,
  height: 150,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z'
}

describe('registro de gravações pendentes', () => {
  it('chama cada função registrada uma vez', () => {
    const a = vi.fn()
    const b = vi.fn()
    const offA = registerPendingEdit(a)
    const offB = registerPendingEdit(b)
    flushPendingEdits()
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
    offA()
    offB()
  })

  it('depois do cancelamento a função não é mais chamada', () => {
    const a = vi.fn()
    const off = registerPendingEdit(a)
    off()
    flushPendingEdits()
    expect(a).not.toHaveBeenCalled()
  })

  it('uma função que lança não impede as outras', () => {
    const ruim = vi.fn(() => {
      throw new Error('falhou')
    })
    const boa = vi.fn()
    const offRuim = registerPendingEdit(ruim)
    const offBoa = registerPendingEdit(boa)
    expect(() => flushPendingEdits()).not.toThrow()
    expect(boa).toHaveBeenCalledTimes(1)
    offRuim()
    offBoa()
  })
})

describe('_flushPersist grava as edições pendentes antes de salvar', () => {
  beforeEach(() => {
    useKanbanStore.setState({ notes: [{ ...note }], isLoaded: true })
    saveMock().mockClear()
  })

  it('a nota salva já tem o texto que estava pendente', async () => {
    const off = registerPendingEdit(() =>
      useKanbanStore.getState().updateNote('n1', { content: 'novo texto' })
    )
    await useKanbanStore.getState()._flushPersist()
    off()

    const saved = saveMock().mock.calls.at(-1)?.[0]
    expect(saved.notes[0].content).toBe('novo texto')
  })

  it('sem nada registrado, salva como sempre', async () => {
    await useKanbanStore.getState()._flushPersist()
    const saved = saveMock().mock.calls.at(-1)?.[0]
    expect(saved.notes[0].content).toBe('antigo')
  })

  it('uma nota que já não existe não é recriada pela gravação pendente', async () => {
    useKanbanStore.setState({ notes: [] })
    const off = registerPendingEdit(() =>
      useKanbanStore.getState().updateNote('n1', { content: 'fantasma' })
    )
    await useKanbanStore.getState()._flushPersist()
    off()

    expect(useKanbanStore.getState().notes).toEqual([])
    expect(saveMock().mock.calls.at(-1)?.[0].notes).toEqual([])
  })
})
