import { FieldHint } from '../ShortcutHint'
import { useState, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'
import type { Project, ProjectLink } from '@sagyou/core/types'
import { PROJECT_COLORS } from '@sagyou/core/types'
import { useKanbanStore } from '../../store/kanban'
import { ModalBase } from '../ModalBase'
import { CancelButton } from '../CancelButton'

interface Props {
  open: boolean
  project?: Project
  onSave: (name: string, description: string, color: string, links: ProjectLink[]) => void
  onClose: () => void
}

export function ProjectModal({ open, project, onSave, onClose }: Props) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState<string>(PROJECT_COLORS[0])
  const [links, setLinks] = useState<ProjectLink[]>([])
  const [newLabel, setNewLabel] = useState('')
  const [newUrl, setNewUrl] = useState('')

  // Code paths are managed live via the store (not draft/saved), so we read the
  // current project fresh and mutate it immediately as the user edits.
  const liveProject = useKanbanStore((s) => s.projects.find((p) => p.id === project?.id))
  const codePaths = liveProject?.codePaths ?? []
  const activeCodePathIds = liveProject?.activeCodePathIds ?? []
  const addCodePath = useKanbanStore((s) => s.addCodePath)
  const removeCodePath = useKanbanStore((s) => s.removeCodePath)
  const toggleCodePath = useKanbanStore((s) => s.toggleCodePath)

  const handleAddCodePath = async (): Promise<void> => {
    if (!project) return
    const { path } = await window.electronAPI.ai.pickDirectory()
    if (!path) return
    const label = path.split(/[\\/]/).filter(Boolean).pop()
    addCodePath(project.id, path, label)
  }

  useEffect(() => {
    if (open) {
      setName(project?.name ?? '')
      setDescription(project?.description ?? '')
      setColor(project?.color ?? PROJECT_COLORS[0])
      setLinks(project?.links ?? [])
      setNewLabel('')
      setNewUrl('')
    }
  }, [open, project])

  if (!open) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSave(name.trim(), description.trim(), color, links)
  }

  const handleAddLink = () => {
    if (!newLabel.trim() || !newUrl.trim()) return
    setLinks((prev) => [...prev, { id: uuidv4(), label: newLabel.trim(), url: newUrl.trim() }])
    setNewLabel('')
    setNewUrl('')
  }

  const handleRemoveLink = (id: string) => {
    setLinks((prev) => prev.filter((l) => l.id !== id))
  }

  const handleLinkKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); handleAddLink() }
  }

  return (
    <ModalBase open={open} onClose={onClose}>
      <div className="relative z-10 w-full max-w-md mx-4 rounded-xl border border-[#2b2b31] bg-[#16161a] shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-[#2b2b31] shrink-0">
          <h2 className="text-base font-semibold text-[#d4d4d4]">
            {project ? 'Editar projeto' : 'Novo projeto'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded text-[#999999] hover:text-[#d4d4d4] hover:bg-[#222227] transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div>
              <label className="block text-xs font-medium text-[#999999] mb-1.5">Nome *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do projeto"
                autoFocus
                className="w-full px-3 py-2 rounded-lg border border-[#2b2b31] bg-[#101014] text-sm text-[#d4d4d4] placeholder-[#999999] focus:outline-none focus:border-[#7c3aed] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#999999] mb-1.5">Descrição</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descrição opcional"
                rows={2}
                className="w-full px-3 py-2 rounded-lg border border-[#2b2b31] bg-[#101014] text-sm text-[#d4d4d4] placeholder-[#999999] focus:outline-none focus:border-[#7c3aed] transition-colors resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#999999] mb-2">Cor</label>
              <div className="flex gap-2 flex-wrap">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="w-7 h-7 rounded-full transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c,
                      outline: color === c ? `2px solid ${c}` : 'none',
                      outlineOffset: '2px'
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Links section */}
            <div>
              <label className="block text-xs font-medium text-[#999999] mb-2">
                Links do projeto
                <span className="ml-1.5 text-[#666666] font-normal">URLs ou caminhos de pastas</span>
              </label>

              {links.length > 0 && (
                <div className="space-y-1.5 mb-3">
                  {links.map((link) => (
                    <div key={link.id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#101014] border border-[#2b2b31] group">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#666666" strokeWidth="2" className="shrink-0">
                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                      </svg>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-[#d4d4d4] font-medium truncate">{link.label}</p>
                        <p className="text-[11px] text-[#666666] truncate">{link.url}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveLink(link.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-[#999999] hover:text-[#e04040]"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <FieldHint text="Enter adiciona">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    onKeyDown={handleLinkKeyDown}
                    placeholder="Rótulo  (ex: Frontend PC Casa)"
                    className="w-full px-3 py-2 rounded-lg border border-[#2b2b31] bg-[#101014] text-sm text-[#d4d4d4] placeholder-[#999999] focus:outline-none focus:border-[#7c3aed] transition-colors"
                  />
                </FieldHint>
                <div className="flex gap-2">
                  <FieldHint text="Enter adiciona" className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                      onKeyDown={handleLinkKeyDown}
                      placeholder="URL ou caminho  (ex: /home/luis/projetos/app)"
                      className="flex-1 px-3 py-2 rounded-lg border border-[#2b2b31] bg-[#101014] text-sm text-[#d4d4d4] placeholder-[#999999] focus:outline-none focus:border-[#7c3aed] transition-colors"
                    />
                  </FieldHint>
                  <button
                    type="button"
                    onClick={handleAddLink}
                    disabled={!newLabel.trim() || !newUrl.trim()}
                    className="px-3 py-2 rounded-lg bg-[#2a2a30] text-[#a080f0] text-sm hover:bg-[#303036] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Code paths section (for the AI code agent) */}
            <div>
              <label className="block text-xs font-medium text-[#999999] mb-2">
                Caminhos de código
                <span className="ml-1.5 text-[#666666] font-normal">pastas no PC onde a IA trabalha</span>
              </label>
              {project && codePaths.length > 0 && (
                <p className="text-[11px] text-[#666666] mb-2">
                  A IA lê as pastas marcadas. Marque quantas quiser.
                </p>
              )}

              {!project ? (
                <p className="text-[11px] text-[#666666] italic">
                  Salve o projeto primeiro para adicionar caminhos de código.
                </p>
              ) : (
                <>
                  {codePaths.length > 0 && (
                    <div className="space-y-1.5 mb-3">
                      {codePaths.map((cp) => {
                        const active = activeCodePathIds.includes(cp.id)
                        return (
                          <div
                            key={cp.id}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg border group transition-colors ${
                              active
                                ? 'bg-[#16161a] border-[#7c3aed]'
                                : 'bg-[#101014] border-[#2b2b31]'
                            }`}
                          >
                            {/* Whole row toggles, so the hit target isn't a tiny box. */}
                            <button
                              type="button"
                              onClick={() => toggleCodePath(project.id, cp.id)}
                              title={active ? 'A IA lê esta pasta — clique para desmarcar' : 'Marcar para a IA ler esta pasta'}
                              className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                            >
                              <span
                                className={`shrink-0 flex items-center justify-center w-4 h-4 rounded border-2 ${
                                  active ? 'border-[#7c3aed] bg-[#7c3aed]' : 'border-[#666666]'
                                }`}
                              >
                                {active && (
                                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                )}
                              </span>
                              <span className="flex-1 min-w-0">
                                {cp.label && (
                                  <span className="block text-xs text-[#d4d4d4] font-medium truncate">{cp.label}</span>
                                )}
                                <span className="block text-[11px] text-[#666666] truncate">{cp.path}</span>
                              </span>
                              {active && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#2a2a30] text-[#a080f0]">
                                  Ativo
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCodePath(project.id, cp.id)}
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-[#999999] hover:text-[#e04040]"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                              </svg>
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddCodePath}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[#2b2b31] text-[#a080f0] text-xs hover:border-[#7c3aed] hover:bg-[#222227] transition-colors"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                    </svg>
                    Adicionar pasta
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 p-5 pt-4 border-t border-[#2b2b31] shrink-0">
            <CancelButton onClick={onClose}>Cancelar</CancelButton>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 text-sm rounded-lg bg-[#7c3aed] text-white font-medium hover:bg-[#6d28d9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {project ? 'Salvar' : 'Criar projeto'}
            </button>
          </div>
        </form>
      </div>
    </ModalBase>
  )
}
