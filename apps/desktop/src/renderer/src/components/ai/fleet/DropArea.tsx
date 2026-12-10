// The target of a dragged session, over the terminals only while a drag is on: it
// shows which half of which pane the session would take.
import { useState } from 'react'
import { edgeAt, paneRects, type Edge, type SplitNode } from './tiling'

interface Hint {
  key: string
  edge: Edge
  box: { x: number; y: number; width: number; height: number }
}

export function DropArea({
  split,
  onDrop
}: {
  split: SplitNode
  onDrop: (target: string, edge: Edge) => void
}): React.JSX.Element {
  const [hint, setHint] = useState<Hint | null>(null)

  const hintAt = (event: React.DragEvent<HTMLDivElement>): Hint | null => {
    const area = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - area.left) / (area.width || 1)) * 100
    const y = ((event.clientY - area.top) / (area.height || 1)) * 100
    const pane = paneRects(split).find(
      (rect) => x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
    )
    if (!pane) return null
    const edge = edgeAt(
      {
        left: area.left + (pane.x / 100) * area.width,
        top: area.top + (pane.y / 100) * area.height,
        width: (pane.width / 100) * area.width,
        height: (pane.height / 100) * area.height
      },
      event.clientX,
      event.clientY
    )
    // The half of the pane that the session would take.
    const half = {
      x: pane.x + (edge === 'right' ? pane.width / 2 : 0),
      y: pane.y + (edge === 'bottom' ? pane.height / 2 : 0),
      width: edge === 'left' || edge === 'right' ? pane.width / 2 : pane.width,
      height: edge === 'top' || edge === 'bottom' ? pane.height / 2 : pane.height
    }
    return { key: pane.key, edge, box: half }
  }

  return (
    <div
      data-testid="drop-area"
      className="absolute inset-0 z-10"
      onDragOver={(event) => {
        event.preventDefault()
        setHint(hintAt(event))
      }}
      onDragLeave={() => setHint(null)}
      onDrop={(event) => {
        event.preventDefault()
        const at = hintAt(event)
        setHint(null)
        if (at) onDrop(at.key, at.edge)
      }}
    >
      {hint && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute border-2 border-[#a080f0] bg-[#30264a]"
          style={{
            left: `${hint.box.x}%`,
            top: `${hint.box.y}%`,
            width: `${hint.box.width}%`,
            height: `${hint.box.height}%`,
            opacity: 0.6
          }}
        />
      )}
    </div>
  )
}
