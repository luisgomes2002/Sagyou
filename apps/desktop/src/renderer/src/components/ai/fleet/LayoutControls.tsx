import { useFleetLayout, type FleetPart } from './fleetLayout'

const PARTS: [FleetPart, string][] = [
  ['sidebar', 'Barra do app'],
  ['tabs', 'Abas'],
  ['details', 'Detalhes']
]

const button =
  'shrink-0 rounded-md border px-2 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]'

/** One show/hide button per bar, pressed while the bar is visible. */
export function LayoutButtons(): React.JSX.Element {
  const hidden = useFleetLayout((state) => state.hidden)
  const toggle = useFleetLayout((state) => state.toggle)
  return (
    <div role="group" aria-label="Mostrar ou esconder" className="flex shrink-0 gap-1">
      {PARTS.map(([part, label]) => (
        <button
          key={part}
          type="button"
          aria-pressed={!hidden[part]}
          onClick={() => toggle(part)}
          title={`${hidden[part] ? 'Mostrar' : 'Esconder'} (Ctrl+Shift+F esconde ou mostra tudo)`}
          className={`${button} ${
            hidden[part]
              ? 'border-[#2b2b31] bg-[#16161a] text-[#8a8a92]'
              : 'border-[#3a3a42] bg-[#2a2a30] text-[#d4d4d4]'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** The way back once the tabs (and their buttons) are hidden. */
export function ShowBarsButton({
  className = ''
}: {
  className?: string
}): React.JSX.Element | null {
  const tabsHidden = useFleetLayout((state) => state.showingSession && state.hidden.tabs)
  const waiting = useFleetLayout((state) => state.waiting)
  const showAll = useFleetLayout((state) => state.showAll)
  if (!tabsHidden) return null
  return (
    <button
      type="button"
      onClick={showAll}
      title="Ctrl+Shift+F"
      className={`${button} border-[#3a3a42] bg-[#2a2a30] text-[#d4d4d4] hover:bg-[#303036] ${className}`}
    >
      Mostrar barras{waiting ? ` · ${waiting} aguardando` : ''}
    </button>
  )
}
