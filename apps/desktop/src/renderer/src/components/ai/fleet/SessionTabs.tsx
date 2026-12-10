import { useEffect, useRef } from 'react'
import { STATUS_STYLE, type SessionStatus } from './format'
import { groupTabs, type SplitNode } from './tiling'
import { Kbd } from '../../ShortcutHint'

export interface SessionItem {
  /** Stable selection key: `run:<id>`, `shell:<id>` or `server:<projectId>`. */
  key: string
  /** A code-agent session, a plain terminal, or a Remote Control server the Sagyou runs. */
  kind: 'run' | 'shell' | 'server'
  title: string
  /** Project · harness for a run; the start folder for a terminal; the state of a server. */
  subtitle: string
  status: SessionStatus
  meta?: string
}

interface TabEvents {
  onSelect: (key: string) => void
  /** Plain terminals only: the × of the tab. */
  onClose?: (key: string) => void
  /** Agent sessions and terminals can be dragged onto the screen, side by side. */
  onDragStart?: (key: string) => void
  onDragEnd?: () => void
}

function SessionTab({
  item,
  position,
  selected,
  selectedRef,
  onSelect,
  onClose,
  onDragStart,
  onDragEnd
}: TabEvents & {
  item: SessionItem
  /** Where the tab is shown, from 1: the first nine answer to Alt+number. */
  position: number
  selected: boolean
  selectedRef: React.RefObject<HTMLButtonElement | null>
}): React.JSX.Element {
  const style = STATUS_STYLE[item.status]
  const draggable = item.kind !== 'server' && Boolean(onDragStart)
  const closable = item.kind === 'shell' && Boolean(onClose)
  const keys = position <= 9 ? `Alt+${position}` : undefined
  return (
    <div
      className={`group flex w-44 shrink-0 items-center rounded-md border transition-colors ${
        selected
          ? 'border-[#3a3a42] bg-[#2a2a30]'
          : 'border-[#2b2b31] bg-[#16161a] hover:bg-[#222227]'
      }`}
    >
      <button
        ref={selected ? selectedRef : undefined}
        type="button"
        draggable={draggable}
        onDragStart={(event) => {
          // A private type: dropped anywhere else it types nothing.
          event.dataTransfer.setData('application/x-sagyou-session', item.key)
          onDragStart?.(item.key)
        }}
        onDragEnd={onDragEnd}
        onClick={() => onSelect(item.key)}
        aria-current={selected ? 'true' : undefined}
        aria-keyshortcuts={keys}
        aria-label={`${item.title} — ${style.label} — ${item.subtitle} — ${item.key.slice(item.key.indexOf(':') + 1)}`}
        title={`${item.title} — ${item.subtitle}`}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]"
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium leading-4 text-[#d4d4d4]">
            {item.title}
          </span>
          <span className="block truncate text-[10px] leading-3 text-[#8a8a92]">
            {item.subtitle}
          </span>
        </span>
        {item.meta && <span className="shrink-0 text-[10px] text-[#8a8a92]">{item.meta}</span>}
        {keys && (
          <Kbd keys={keys} className="hidden group-focus-within:inline group-hover:inline" />
        )}
      </button>
      {closable && (
        <button
          type="button"
          onClick={() => onClose?.(item.key)}
          aria-label={`Fechar ${item.title}`}
          title={`Fechar ${item.title}`}
          className="mr-1 shrink-0 rounded px-1 text-sm text-[#8a8a92] hover:text-[#ededed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]"
        >
          ×
        </button>
      )}
    </div>
  )
}

/** The session list scrolls independently so terminal width and the "+" stay available. */
export function SessionTabs({
  items,
  splits = [],
  selectedKey,
  onSelect,
  onNew,
  starting,
  onClose,
  onDragStart,
  onDragEnd,
  onDropBack
}: TabEvents & {
  items: SessionItem[]
  /** The tabs of each split stay together. */
  splits?: SplitNode[]
  selectedKey: string | null
  onNew: () => void
  starting: boolean
  /** A pane of a split was dropped back here. */
  onDropBack?: () => void
}): React.JSX.Element {
  const selectedRef = useRef<HTMLButtonElement>(null)
  const selectedExists = items.some((item) => item.key === selectedKey)

  useEffect(() => {
    if (selectedExists)
      selectedRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [selectedKey, selectedExists])

  const groups = groupTabs(items, splits)
  const order = groups.flat()
  const tab = (item: SessionItem): React.JSX.Element => (
    <SessionTab
      key={item.key}
      item={item}
      position={order.indexOf(item) + 1}
      selected={item.key === selectedKey}
      selectedRef={selectedRef}
      onSelect={onSelect}
      onClose={onClose}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    />
  )

  return (
    <nav
      aria-label="Sessões"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        onDropBack?.()
      }}
      className="flex min-w-0 shrink-0 items-center gap-3 border-b border-[#2b2b31] bg-[#121216] px-3 py-1 "
    >
      <div className="shrink-0">
        <h1 className="text-xs font-semibold text-[#ededed]">Código</h1>
        <p className="text-[10px] text-[#8a8a92]">Ativas · {items.length}</p>
      </div>
      <div
        role="group"
        aria-label="Sessões ativas"
        className="flex min-w-0 items-center gap-1.5 overflow-x-auto"
      >
        {items.length === 0 ? (
          <p className="shrink-0 py-1 text-xs text-[#8a8a92]">Nenhuma sessão em andamento.</p>
        ) : (
          groups.map((group) =>
            group.length === 1 ? (
              tab(group[0])
            ) : (
              <div
                key={`split:${group[0].key}`}
                role="group"
                aria-label={`Divisão: ${group.map((item) => item.title).join(', ')}`}
                className="flex shrink-0 gap-1 rounded-lg border border-[#55555f] p-px"
              >
                {group.map(tab)}
              </div>
            )
          )
        )}
      </div>
      <button
        type="button"
        onClick={onNew}
        disabled={starting}
        aria-label={starting ? 'Abrindo terminal…' : 'Nova sessão'}
        title={starting ? 'Abrindo terminal…' : 'Nova sessão'}
        className="shrink-0 rounded-md px-2.5 py-1 text-lg leading-none text-[#a080f0] hover:bg-[#2a2a30] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0] disabled:cursor-wait disabled:opacity-70"
      >
        +
      </button>
    </nav>
  )
}
