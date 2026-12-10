import { SHORTCUTS } from './shortcuts'

/** A low line under the terminals with the shortcuts that work there right now. */
export function ShortcutBar({
  split,
  canSplit
}: {
  split: boolean
  /** There is another session that could be dragged onto this one. */
  canSplit: boolean
}): React.JSX.Element {
  const shown = SHORTCUTS.filter(
    (item) => item.bar === 'session' || (split && item.bar === 'split')
  )
  return (
    <div
      role="note"
      aria-label="Atalhos"
      className="flex h-6 shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-[#2b2b31] bg-[#121216] px-3 text-[11px] text-[#8a8a92]"
    >
      {shown.map((item) => (
        <span key={item.keys}>
          <kbd className="font-sans font-medium text-[#d4d4d4]">{item.keys}</kbd> {item.action}
        </span>
      ))}
      {!split && canSplit && <span>Arraste uma aba para dividir a tela</span>}
    </div>
  )
}
