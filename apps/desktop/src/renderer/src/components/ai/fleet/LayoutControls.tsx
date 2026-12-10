// A bar of the Sessões de código screen is closed from the bar itself and leaves a
// thin strip where it was (spec docs/specs/2026-12-09-terminal-fleet.md).
import { allHidden, isSidebarHidden, useFleetLayout } from './fleetLayout'

const rail =
  'rounded px-1 text-sm text-[#999999] hover:bg-[#222227] hover:text-[#d4d4d4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]'

/** The one way back, besides the shortcut, once everything is hidden. */
export function ShowBarsButton({
  className = ''
}: {
  className?: string
}): React.JSX.Element | null {
  const tabsHidden = useFleetLayout((state) => state.showingSession && state.hidden.tabs)
  const waiting = useFleetLayout((state) => state.waiting)
  if (!tabsHidden) return null
  return (
    <button
      type="button"
      onClick={() => useFleetLayout.getState().showAll()}
      title="Ctrl+Shift+F"
      className={`shrink-0 rounded-md border border-[#2b2b31] bg-[#2a2a30] px-2 py-1 text-[11px] text-[#d4d4d4] hover:bg-[#303036] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0] ${className}`}
    >
      Mostrar barras{waiting ? ` · ${waiting} aguardando` : ''}
    </button>
  )
}

/** A thin strip where the app sidebar was. With everything hidden, not even that. */
export function SidebarRail({ view }: { view: string }): React.JSX.Element | null {
  const show = useFleetLayout((state) => isSidebarHidden(state, view) && !allHidden(state))
  if (!show) return null
  return (
    <div className="flex w-6 shrink-0 flex-col items-center border-r border-[#2b2b31] bg-[#121216] pt-2">
      <button
        type="button"
        onClick={() => useFleetLayout.getState().toggle('sidebar')}
        aria-label="Mostrar barra lateral"
        title="Mostrar barra lateral"
        className={rail}
      >
        »
      </button>
    </div>
  )
}

/** The same strip, on the right, where the inspector was. */
export function DetailsRail(): React.JSX.Element | null {
  const show = useFleetLayout((state) => state.hidden.details && !allHidden(state))
  if (!show) return null
  return (
    <div className="flex w-6 shrink-0 flex-col items-center border-l border-[#2b2b31] bg-[#121216] pt-2">
      <button
        type="button"
        onClick={() => useFleetLayout.getState().toggle('details')}
        aria-label="Mostrar detalhes"
        title="Mostrar detalhes"
        className={rail}
      >
        «
      </button>
    </div>
  )
}
