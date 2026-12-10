import { useEffect, useLayoutEffect, useRef } from 'react'
import { NOTE_PANEL_MAX_WIDTH, NOTE_PANEL_MIN_WIDTH } from '@sagyou/core/types'
import { fractionFromPointer, stepFraction } from '../utils/notePanel'

interface Props {
  fraction: number
  /** Rectangle of the Canvas area (panel + canvas), read when a drag moves. */
  getArea: () => { left: number; width: number }
  /** During a drag: shows the width without saving it. */
  onPreview: (fraction: number) => void
  /** On release, or on each arrow key: the width to keep. */
  onCommit: (fraction: number) => void
}

/** Draggable edge between the note panel and the canvas. */
export function NotePanelDivider({
  fraction,
  getArea,
  onPreview,
  onCommit
}: Props): React.JSX.Element {
  const getAreaRef = useRef(getArea)
  const onPreviewRef = useRef(onPreview)
  const onCommitRef = useRef(onCommit)
  useLayoutEffect(() => {
    getAreaRef.current = getArea
    onPreviewRef.current = onPreview
    onCommitRef.current = onCommit
  })
  const stopDragRef = useRef<(() => void) | null>(null)

  // A drag still running when this unmounts must not leave listeners on the window.
  useEffect(() => () => stopDragRef.current?.(), [])

  const startDrag = (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    e.preventDefault()
    let last: number | null = null

    const onMove = (ev: MouseEvent): void => {
      const area = getAreaRef.current()
      last = fractionFromPointer(area.left, area.width, ev.clientX)
      onPreviewRef.current(last)
    }
    const stop = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      stopDragRef.current = null
    }
    const onUp = (): void => {
      stop()
      if (last !== null) onCommitRef.current(last)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    stopDragRef.current = stop
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = stepFraction(fraction, e.key === 'ArrowLeft' ? 1 : -1)
    if (next !== fraction) onCommit(next)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      title="← → muda a largura"
      aria-label="Redimensionar o painel da nota"
      aria-valuenow={Math.round(fraction * 100)}
      aria-valuetext={`Painel com ${Math.round(fraction * 100)}% da largura`}
      aria-valuemin={Math.round(NOTE_PANEL_MIN_WIDTH * 100)}
      aria-valuemax={Math.round(NOTE_PANEL_MAX_WIDTH * 100)}
      tabIndex={0}
      onMouseDown={startDrag}
      onKeyDown={onKeyDown}
      className="w-1 shrink-0 cursor-col-resize bg-[#2b2b31] hover:bg-[#303036] focus-visible:bg-[#6d5bb8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d5bb8]"
    />
  )
}
