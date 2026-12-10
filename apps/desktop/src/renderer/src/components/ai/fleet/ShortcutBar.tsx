import { SHORTCUTS } from '../../../utils/shortcuts'

/** A low line under the terminals with the shortcuts that work there right now. */
export function ShortcutBar({
  split,
  canSplit,
  canSwitch = false,
  shell = false
}: {
  split: boolean
  /** The active session is a plain terminal, which can be closed from the keyboard. */
  shell?: boolean
  /** There is another session that could be dragged onto this one. */
  canSplit: boolean
  /** There are two tabs or more to switch between. */
  canSwitch?: boolean
}): React.JSX.Element {
  const shown = SHORTCUTS.filter(
    (item) =>
      item.bar === 'session' ||
      (canSwitch && item.bar === 'switch') ||
      (shell && item.bar === 'shell') ||
      (split && item.bar === 'split')
  )
  return (
    <div
      role="note"
      aria-label="Atalhos"
      className="flex min-h-6 shrink-0 flex-wrap items-center gap-x-4 gap-y-0.5 border-t border-[#2b2b31] bg-[#121216] px-3 py-0.5 text-[11px] text-[#8a8a92]"
    >
      {shown.map((item) => (
        <span key={item.keys} className="whitespace-nowrap">
          <kbd className="font-sans font-medium text-[#d4d4d4]">{item.keys}</kbd> {item.action}
        </span>
      ))}
      {!split && canSplit && <span>Arraste uma aba para dividir a tela</span>}
    </div>
  )
}
