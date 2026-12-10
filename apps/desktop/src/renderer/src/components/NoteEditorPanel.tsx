import { Kbd } from './ShortcutHint'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NOTE_COLORS, type StickyNote } from '@sagyou/core/types'
import { NoteLinksDrawer } from './NoteLinksDrawer'
import { registerPendingEdit } from '../services/pendingEdits'
import { NOTE_AUTOSAVE_MS } from '../utils/notePanel'

/** What the panel writes: only the field the user changed, never the whole note. */
export type NoteEdit = Partial<
  Pick<
    StickyNote,
    'content' | 'color' | 'borderStyle' | 'taskIds' | 'connections' | 'goalIds' | 'completedAt'
  >
>

interface Props {
  /** Always the note as it is in the store right now; the parent keys this panel by note id. */
  note: StickyNote
  /** Writes to the store (updateNote). */
  onChange: (edit: NoteEdit) => void
  onClose: () => void
  /** The text being typed, on every keystroke (null once it was written), so the card can follow. */
  onDraft?: (content: string | null) => void
  /** Start with the Conexões drawer open (tests). */
  linksOpen?: boolean
}

type SaveState = 'idle' | 'saving' | 'saved'

/**
 * Editor of a regular canvas note, shown in a panel beside the canvas. Only the
 * text is a local draft (written 1.5 s after the last keystroke, and whenever the
 * store saves, the window loses focus or the panel goes away); colour, border,
 * "Concluída" and the links are written at once from the note in the store, so a
 * stale draft can never undo a change made on the canvas meanwhile.
 */
export function NoteEditorPanel({
  note,
  onChange,
  onClose,
  onDraft,
  linksOpen = false
}: Props): React.JSX.Element {
  const [draft, setDraft] = useState(note.content)
  const [status, setStatus] = useState<SaveState>('idle')
  const [drawerOpen, setDrawerOpen] = useState(linksOpen)

  const noteRef = useRef(note)
  const onChangeRef = useRef(onChange)
  const onCloseRef = useRef(onClose)
  const onDraftRef = useRef(onDraft)
  const drawerOpenRef = useRef(drawerOpen)
  // Latest props for the handlers below (and for the unmount flush); never written in render.
  useLayoutEffect(() => {
    noteRef.current = note
    onChangeRef.current = onChange
    onCloseRef.current = onClose
    onDraftRef.current = onDraft
    drawerOpenRef.current = drawerOpen
  })

  const draftRef = useRef(note.content)
  const dirtyRef = useRef(false)
  // The text the note had when the current typing started.
  const baseRef = useRef<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const panelRef = useRef<HTMLElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)

  const flushDraft = useCallback((): void => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (!dirtyRef.current) return
    dirtyRef.current = false
    const base = baseRef.current
    baseRef.current = null
    const current = noteRef.current.content
    // Someone else (sync, an agent over MCP) changed the text while this was being typed and the
    // draft is back to what it started from: it has nothing to add, so it must not undo that change.
    const revertedOverNewer = base !== null && current !== base && draftRef.current === base
    if (revertedOverNewer) {
      draftRef.current = current
      if (mountedRef.current) setDraft(current)
    } else if (draftRef.current !== current) {
      onChangeRef.current({ content: draftRef.current })
    }
    onDraftRef.current?.(null)
    if (mountedRef.current) setStatus('saved')
  }, [])

  // Focus the text with the cursor at the end when the panel opens.
  useEffect(() => {
    const el = fieldRef.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  // The store's own saves (lock, app close, MCP) and unmounting write the draft first.
  useEffect(() => {
    mountedRef.current = true
    const unregister = registerPendingEdit(flushDraft)
    const onBlur = (): void => flushDraft()
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('blur', onBlur)
      unregister()
      mountedRef.current = false
      flushDraft()
    }
  }, [flushDraft])

  // A change that comes from outside (another device) shows up unless text is being typed.
  useEffect(() => {
    if (dirtyRef.current) return
    draftRef.current = note.content
    setDraft(note.content)
  }, [note.content])

  // Escape: a menu that already handled it wins; then the drawer; then the panel.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // An Escape that cancels an IME conversion is not "close the panel".
      if (e.isComposing) return
      const target = e.target as Node | null
      const inside = !!target && !!panelRef.current?.contains(target)
      const element = target instanceof Element ? target : null
      // Outside the panel it counts unless the user is typing or a dialog is open: the canvas,
      // a card, the divider and the page itself are all fine.
      const elsewhere =
        !element ||
        !element.closest(
          'input, textarea, select, [contenteditable], [role="dialog"], [aria-modal="true"]'
        )
      if (!inside && !elsewhere) return
      e.preventDefault()
      if (drawerOpenRef.current) {
        setDrawerOpen(false)
        return
      }
      flushDraft()
      onCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [flushDraft])

  const onText = (value: string): void => {
    if (!dirtyRef.current) baseRef.current = noteRef.current.content
    draftRef.current = value
    dirtyRef.current = true
    onDraftRef.current?.(value)
    setDraft(value)
    setStatus('saving')
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flushDraft, NOTE_AUTOSAVE_MS)
  }

  const completed = !!note.completedAt
  const borderStyle = note.borderStyle ?? 'solid'

  return (
    <section
      ref={panelRef}
      aria-label="Editor da nota"
      className="relative flex h-full w-full min-w-0 bg-[#0b0b0f] text-[#d4d4d4]"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-3 border-b border-[#2b2b31] px-3 py-1.5">
          <button
            type="button"
            onClick={() => {
              flushDraft()
              onClose()
            }}
            className="rounded-md border border-[#2b2b31] bg-[#16161a] px-3 py-1 text-[11px] text-[#d4d4d4] hover:bg-[#222227]"
          >
            Fechar
          </button>
          <Kbd keys="Esc" />
          <span aria-live="polite" className="text-[10px] text-[#999999]">
            {status === 'saving' ? 'Salvando…' : status === 'saved' ? 'Salvo' : ''}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <textarea
            ref={fieldRef}
            aria-label="Texto da nota"
            value={draft}
            onChange={(e) => onText(e.target.value)}
            className="h-full min-h-[300px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#d4d4d4] outline-none"
            placeholder="Escreva o conteúdo da nota..."
            style={{
              textDecoration: completed ? 'line-through' : undefined,
              opacity: completed ? 0.55 : 1
            }}
          />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-[#2b2b31] px-3 py-2">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={completed}
              onChange={(e) =>
                onChange({
                  completedAt: e.target.checked
                    ? (note.completedAt ?? new Date().toISOString())
                    : undefined
                })
              }
              className="h-3.5 w-3.5 rounded accent-[#6d5bb8]"
            />
            <span className="text-[10px] text-[#888]">Concluída</span>
          </label>
          <div className="h-4 w-px bg-[#2b2b31]" />
          <span className="text-[10px] text-[#999999]">Cor:</span>
          {NOTE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Cor ${c}`}
              aria-pressed={note.color === c}
              onClick={() => onChange({ color: c })}
              className="h-5 w-5 rounded-full transition-transform hover:scale-110"
              style={{
                backgroundColor: c,
                // A neutral ring marks the choice; the colour itself is only the dot.
                boxShadow: note.color === c ? '0 0 0 2px #0b0b0f, 0 0 0 4px #d4d4d4' : 'none'
              }}
            />
          ))}
          <div className="ml-2 flex items-center gap-1 text-[10px]">
            <span className="text-[#999999]">Borda:</span>
            {(['solid', 'dashed'] as const).map((style) => (
              <button
                key={style}
                type="button"
                aria-pressed={borderStyle === style}
                onClick={() => onChange({ borderStyle: style })}
                className={`rounded border px-2 py-1 ${borderStyle === style ? 'border-[#a080f0] text-[#d4d4d4]' : 'border-[#2b2b31] text-[#999999]'}`}
              >
                {style === 'solid' ? 'Reta' : 'Pontilhada'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <NoteLinksDrawer
        noteId={note.id}
        taskIds={note.taskIds ?? (note.taskId ? [note.taskId] : [])}
        connections={note.connections ?? []}
        goalIds={note.goalIds ?? []}
        onChange={onChange}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
    </section>
  )
}
