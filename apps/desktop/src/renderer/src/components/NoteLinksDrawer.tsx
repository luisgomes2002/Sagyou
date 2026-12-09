import { useMemo, useState } from 'react'
import { useKanbanStore } from '../store/kanban'
import { isDoneColumn } from '@sagyou/core/columns'
import { PRIORITY_CONFIG, type Task } from '@sagyou/core/types'

type LinkChange = { taskIds: string[] } | { connections: string[] } | { goalIds: string[] }

interface Props {
  noteId: string
  taskIds: string[]
  connections: string[]
  goalIds: string[]
  /** Each change carries only the list that changed, worked out from the props. */
  onChange: (next: LinkChange) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}

type Dropdown = 'task' | 'note' | 'goal'

const plain = (html: string): string => html.replace(/<[^>]+>/g, '')

function CloseIcon(): React.JSX.Element {
  return (
    <svg
      width="9"
      height="9"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function ChevronIcon(): React.JSX.Element {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

/**
 * The note's links (tasks, notes, goals). Collapsed it is a narrow strip with a
 * button and the link count; open it is a drawer laid over the text, never
 * beside it, so the text keeps the whole panel width.
 */
export function NoteLinksDrawer({
  noteId,
  taskIds,
  connections,
  goalIds,
  onChange,
  open,
  onOpenChange
}: Props): React.JSX.Element {
  const projects = useKanbanStore((s) => s.projects)
  const allTasks = useKanbanStore((s) => s.tasks)
  const allNotes = useKanbanStore((s) => s.notes)
  const allGoals = useKanbanStore((s) => s.goals)

  const [openDropdown, setOpenDropdown] = useState<Dropdown | null>(null)
  const [ddSearch, setDdSearch] = useState('')

  const activeProjects = useMemo(() => projects.filter((p) => !p.archivedAt), [projects])

  const linkedTasks = taskIds
    .map((id) => allTasks.find((t) => t.id === id))
    .filter(Boolean) as Task[]
  const connectedNotes = allNotes.filter((n) => n.type !== 'text' && connections.includes(n.id))
  const connectedGoals = allGoals.filter((g) => goalIds.includes(g.id))

  const search = ddSearch.toLowerCase()

  const availTasks = useMemo(() => {
    return allTasks
      .filter((t) => {
        if (taskIds.includes(t.id)) return false
        const proj = activeProjects.find((p) => p.id === t.projectId)
        if (!proj) return false
        const doneCol = proj.columns.find((c) => isDoneColumn(c))
        if (doneCol && doneCol.id === t.columnId) return false
        if (search && !t.title.toLowerCase().includes(search)) return false
        return true
      })
      .slice(0, 25)
  }, [allTasks, taskIds, activeProjects, search])

  const availNotes = useMemo(() => {
    return allNotes
      .filter((n) => {
        if (n.id === noteId || n.type === 'text' || n.completedAt || connections.includes(n.id))
          return false
        if (search && !plain(n.content).toLowerCase().includes(search)) return false
        return true
      })
      .slice(0, 25)
  }, [allNotes, noteId, connections, search])

  const availGoals = useMemo(() => {
    return allGoals
      .filter((g) => {
        if (goalIds.includes(g.id)) return false
        if (search && !g.title.toLowerCase().includes(search)) return false
        return true
      })
      .slice(0, 25)
  }, [allGoals, goalIds, search])

  // Only links that still exist: a deleted task or goal can leave its id behind in the note.
  const total = linkedTasks.length + connectedNotes.length + connectedGoals.length

  const toggleDropdown = (which: Dropdown): void => {
    setOpenDropdown(openDropdown === which ? null : which)
    setDdSearch('')
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // First Escape closes the open menu only; the panel sees it as handled.
    if (e.key === 'Escape' && openDropdown) {
      e.preventDefault()
      e.stopPropagation()
      setOpenDropdown(null)
    }
  }

  const filterBox = (
    <div className="p-1.5 border-b border-[#2b2b31]">
      <input
        type="text"
        aria-label="Filtrar"
        value={ddSearch}
        onChange={(e) => setDdSearch(e.target.value)}
        placeholder="Filtrar..."
        autoFocus
        className="w-full px-2 py-1 rounded text-[11px] outline-none bg-[#0b0b0f] border border-[#2b2b31] text-[#ccc] placeholder-[#555]"
      />
    </div>
  )

  const menuClass =
    'absolute left-0 right-0 top-full mt-1 rounded-lg border border-[#2b2b31] bg-[#16161a] shadow-xl z-30 max-h-52 flex flex-col'
  const triggerClass =
    'w-full flex items-center justify-between px-2 py-1.5 rounded-md border border-[#2b2b31] text-[11px] text-[#999999] hover:text-[#d4d4d4] hover:bg-[#222227]'
  const chipClass =
    'flex items-center gap-1.5 px-2 py-1 mt-1 rounded-md bg-[#16161a] border border-[#2b2b31]'
  const removeClass = 'p-0.5 rounded hover:bg-[#222227] hover:text-red-400'
  const headingClass = 'text-[10px] font-semibold uppercase tracking-wider text-[#999999]'

  return (
    <>
      <button
        type="button"
        aria-label="Conexões"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className="shrink-0 w-7 border-l border-[#2b2b31] bg-[#16161a] text-[#999999] hover:text-[#d4d4d4] hover:bg-[#222227] flex flex-col items-center gap-2 pt-3"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          aria-hidden="true"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
        <span className="text-[10px] tabular-nums">{total}</span>
      </button>

      {open && (
        <aside
          aria-label="Conexões"
          onKeyDown={onKeyDown}
          className="absolute inset-y-0 right-0 z-20 w-72 max-w-full flex flex-col overflow-hidden border-l border-[#2b2b31] bg-[#0b0b0f] shadow-xl"
        >
          <div className="px-4 py-3 border-b border-[#2b2b31] flex items-center justify-between">
            <span className={headingClass}>Conexões</span>
            <button
              type="button"
              aria-label="Recolher conexões"
              onClick={() => onOpenChange(false)}
              className="p-0.5 rounded text-[#999999] hover:text-[#d4d4d4] hover:bg-[#222227]"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
            <div>
              <span className={headingClass}>Tasks ({taskIds.length})</span>
              {linkedTasks.map((t) => {
                const proj = projects.find((p) => p.id === t.projectId)
                return (
                  <div key={t.id} className={chipClass}>
                    <span
                      className="shrink-0 text-[9px]"
                      style={{ color: PRIORITY_CONFIG[t.priority].color }}
                    >
                      ⬤
                    </span>
                    <span className="text-[11px] text-[#ccc] truncate flex-1">{t.title}</span>
                    {proj && <span className="text-[9px] text-[#999999] shrink-0">{proj.name}</span>}
                    <button
                      type="button"
                      aria-label={`Remover vínculo com ${t.title}`}
                      onClick={() => onChange({ taskIds: taskIds.filter((id) => id !== t.id) })}
                      className={removeClass}
                    >
                      <CloseIcon />
                    </button>
                  </div>
                )
              })}
              <div className="relative mt-1">
                <button
                  type="button"
                  onClick={() => toggleDropdown('task')}
                  className={triggerClass}
                >
                  Vincular task... <ChevronIcon />
                </button>
                {openDropdown === 'task' && (
                  <div className={menuClass}>
                    {filterBox}
                    <div className="overflow-y-auto flex-1">
                      {availTasks.length === 0 ? (
                        <p className="px-3 py-2 text-[11px] text-[#999999]">Nenhum resultado</p>
                      ) : (
                        availTasks.map((t) => {
                          const proj = activeProjects.find((p) => p.id === t.projectId)
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                onChange({ taskIds: [...taskIds, t.id] })
                                setOpenDropdown(null)
                              }}
                              className="w-full text-left px-2.5 py-1.5 flex items-center gap-2 hover:bg-[#222227]"
                            >
                              <span
                                className="text-[9px]"
                                style={{ color: PRIORITY_CONFIG[t.priority].color }}
                              >
                                ⬤
                              </span>
                              <span className="text-[11px] text-[#ccc] truncate flex-1">
                                {t.title}
                              </span>
                              {proj && (
                                <span className="text-[9px] text-[#999999] shrink-0">{proj.name}</span>
                              )}
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-[#2b2b31] pt-3">
              <span className={headingClass}>Notas ({connections.length})</span>
              {connectedNotes.map((cn) => (
                <div key={cn.id} className={chipClass}>
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: cn.color }}
                  />
                  <span className="text-[11px] text-[#ccc] truncate flex-1">
                    {plain(cn.content).slice(0, 25) || 'Nota'}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remover vínculo com ${plain(cn.content).slice(0, 25) || 'Nota'}`}
                    onClick={() =>
                      onChange({ connections: connections.filter((id) => id !== cn.id) })
                    }
                    className={removeClass}
                  >
                    <CloseIcon />
                  </button>
                </div>
              ))}
              <div className="relative mt-1">
                <button
                  type="button"
                  onClick={() => toggleDropdown('note')}
                  className={triggerClass}
                >
                  Conectar nota... <ChevronIcon />
                </button>
                {openDropdown === 'note' && (
                  <div className={menuClass}>
                    {filterBox}
                    <div className="overflow-y-auto flex-1">
                      {availNotes.length === 0 ? (
                        <p className="px-3 py-2 text-[11px] text-[#999999]">Nenhum resultado</p>
                      ) : (
                        availNotes.map((fn) => (
                          <button
                            key={fn.id}
                            type="button"
                            onClick={() => {
                              onChange({ connections: [...connections, fn.id] })
                              setOpenDropdown(null)
                            }}
                            className="w-full text-left px-2.5 py-1.5 flex items-center gap-2 hover:bg-[#222227]"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: fn.color }}
                            />
                            <span className="text-[11px] text-[#ccc] truncate">
                              {plain(fn.content).slice(0, 30) || 'Nota'}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-[#2b2b31] pt-3">
              <span className={headingClass}>Metas ({goalIds.length})</span>
              {connectedGoals.map((cg) => (
                <div key={cg.id} className={chipClass}>
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: cg.color }}
                  />
                  <span className="text-[11px] text-[#ccc] truncate flex-1">{cg.title}</span>
                  <span className="text-[9px] text-[#999999]">
                    {cg.target} {cg.unit}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remover vínculo com ${cg.title}`}
                    onClick={() => onChange({ goalIds: goalIds.filter((id) => id !== cg.id) })}
                    className={removeClass}
                  >
                    <CloseIcon />
                  </button>
                </div>
              ))}
              <div className="relative mt-1">
                <button
                  type="button"
                  onClick={() => toggleDropdown('goal')}
                  className={triggerClass}
                >
                  Vincular meta... <ChevronIcon />
                </button>
                {openDropdown === 'goal' && (
                  <div className={menuClass}>
                    {filterBox}
                    <div className="overflow-y-auto flex-1">
                      {availGoals.length === 0 ? (
                        <p className="px-3 py-2 text-[11px] text-[#999999]">Nenhum resultado</p>
                      ) : (
                        availGoals.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              onChange({ goalIds: [...goalIds, g.id] })
                              setOpenDropdown(null)
                            }}
                            className="w-full text-left px-2.5 py-1.5 flex items-center gap-2 hover:bg-[#222227]"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: g.color }}
                            />
                            <span className="text-[11px] text-[#ccc]">{g.title}</span>
                            <span className="text-[9px] text-[#999999]">
                              {g.target} {g.unit}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>
      )}
    </>
  )
}
