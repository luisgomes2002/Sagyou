// Largura do painel de notas: guardada em uiPreferences, sobrevive a salvar,
// carregar e importar backup.
import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('../../services/ElectronStorage', () => {
  return {
    ElectronStorage: vi.fn(function ElectronStorage(this: Record<string, unknown>) {
      this.load = vi.fn().mockResolvedValue({
        projects: [],
        tasks: [],
        sprints: [],
        tombstones: [],
        notes: [],
        goals: [],
        habits: [],
        lists: []
      })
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

import { useKanbanStore } from '../../store/kanban'
import { ElectronStorage } from '../../services/ElectronStorage'
import { DEFAULT_UI_PREFERENCES } from '@sagyou/core/types'

type StorageMock = {
  load: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
  importBackup: ReturnType<typeof vi.fn>
}

function getStorageMock(): StorageMock {
  return vi.mocked(ElectronStorage).mock.instances[0] as unknown as StorageMock
}

function backupWith(uiPreferences?: unknown): { success: true; data: Record<string, unknown> } {
  return {
    success: true,
    data: {
      version: 7,
      exportedAt: new Date().toISOString(),
      projects: [],
      tasks: [],
      sprints: [],
      tombstones: [],
      notes: [],
      goals: [],
      habits: [],
      lists: [],
      ...(uiPreferences === undefined ? {} : { uiPreferences })
    }
  }
}

describe('notePanelWidth na store', () => {
  beforeEach(() => {
    useKanbanStore.setState({ uiPreferences: { ...DEFAULT_UI_PREFERENCES }, isLoaded: false })
    getStorageMock().save.mockClear()
  })

  it('é salvo junto com as preferências de interface', async () => {
    const store = useKanbanStore.getState()
    store.setUiPreferences({ ...store.uiPreferences, notePanelWidth: 0.4 })
    await useKanbanStore.getState()._flushPersist()

    const saved = getStorageMock().save.mock.calls.at(-1)?.[0]
    expect(saved.uiPreferences.notePanelWidth).toBe(0.4)
  })

  it('um valor fora da faixa não é guardado', () => {
    const store = useKanbanStore.getState()
    store.setUiPreferences({ ...store.uiPreferences, notePanelWidth: 0.9 })
    expect(useKanbanStore.getState().uiPreferences).not.toHaveProperty('notePanelWidth')
  })

  it('loadData mantém o valor salvo e, sem ele, não inventa um', async () => {
    const storage = getStorageMock()
    storage.load.mockResolvedValueOnce({
      uiPreferences: { ...DEFAULT_UI_PREFERENCES, notePanelWidth: 0.35 }
    })
    await useKanbanStore.getState().loadData()
    expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBe(0.35)

    storage.load.mockResolvedValueOnce({ uiPreferences: { ...DEFAULT_UI_PREFERENCES } })
    await useKanbanStore.getState().loadData()
    expect(useKanbanStore.getState().uiPreferences).not.toHaveProperty('notePanelWidth')
  })

  describe('importar backup', () => {
    beforeEach(() => {
      useKanbanStore.setState({
        uiPreferences: { ...DEFAULT_UI_PREFERENCES, notePanelWidth: 0.4 }
      })
    })

    it('um backup com uiPreferences sem a largura mantém a largura local', async () => {
      getStorageMock().importBackup.mockResolvedValueOnce(
        backupWith({ ...DEFAULT_UI_PREFERENCES, theme: 'light' })
      )
      await useKanbanStore.getState().importBackup()

      const prefs = useKanbanStore.getState().uiPreferences
      expect(prefs.theme).toBe('light')
      expect(prefs.notePanelWidth).toBe(0.4)
    })

    it('um backup com largura inválida também mantém a local', async () => {
      getStorageMock().importBackup.mockResolvedValueOnce(
        backupWith({ ...DEFAULT_UI_PREFERENCES, notePanelWidth: 0.9 })
      )
      await useKanbanStore.getState().importBackup()
      expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBe(0.4)
    })

    it('um backup com largura válida aplica a do backup', async () => {
      getStorageMock().importBackup.mockResolvedValueOnce(
        backupWith({ ...DEFAULT_UI_PREFERENCES, notePanelWidth: 0.35 })
      )
      await useKanbanStore.getState().importBackup()
      expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBe(0.35)
    })

    it('um backup sem uiPreferences não muda nada', async () => {
      getStorageMock().importBackup.mockResolvedValueOnce(backupWith())
      await useKanbanStore.getState().importBackup()
      expect(useKanbanStore.getState().uiPreferences.notePanelWidth).toBe(0.4)
    })
  })
})
