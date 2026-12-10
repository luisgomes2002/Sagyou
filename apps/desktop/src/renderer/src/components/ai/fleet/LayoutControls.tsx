// Each bar of the Sessões de código screen is closed from the bar itself, and
// leaves a small button where it was (spec docs/specs/2026-12-09-terminal-fleet.md).
import { allHidden, isSidebarHidden, useFleetLayout } from './fleetLayout'

const button =
  'shrink-0 rounded-md border border-[#2b2b31] bg-[#2a2a30] px-2 py-1 text-[11px] text-[#d4d4d4] hover:bg-[#303036] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]'

export function TileButton(): React.JSX.Element {
  const tiled = useFleetLayout((state) => state.tiled)
  const toggle = useFleetLayout((state) => state.toggleTiled)
  return (
    <button
      type="button"
      aria-pressed={tiled}
      onClick={toggle}
      title="Alt+setas muda o painel · Ctrl+Shift+Enter abre um terminal · Ctrl+Shift+M amplia"
      className={`${button} ${tiled ? 'ring-1 ring-[#a080f0]' : ''}`}
    >
      Lado a lado
    </button>
  )
}

export function HideTabsButton(): React.JSX.Element {
  const toggle = useFleetLayout((state) => state.toggle)
  return (
    <button
      type="button"
      onClick={() => toggle('tabs')}
      title="Ctrl+Shift+F esconde ou mostra tudo"
      className={button}
    >
      Esconder abas
    </button>
  )
}

/** The way back once the tabs are hidden; with everything hidden it brings all back. */
export function ShowBarsButton({
  className = ''
}: {
  className?: string
}): React.JSX.Element | null {
  const tabsHidden = useFleetLayout((state) => state.showingSession && state.hidden.tabs)
  const everything = useFleetLayout(allHidden)
  const waiting = useFleetLayout((state) => state.waiting)
  if (!tabsHidden) return null
  return (
    <button
      type="button"
      onClick={() => {
        const layout = useFleetLayout.getState()
        if (everything) layout.showAll()
        else layout.toggle('tabs')
      }}
      title="Ctrl+Shift+F"
      className={`${button} ${className}`}
    >
      {everything ? 'Mostrar barras' : 'Mostrar abas'}
      {waiting ? ` · ${waiting} aguardando` : ''}
    </button>
  )
}

/** A thin strip where the app sidebar was. With everything hidden, not even that. */
export function SidebarRail({ view }: { view: string }): React.JSX.Element | null {
  const show = useFleetLayout((state) => isSidebarHidden(state, view) && !allHidden(state))
  const toggle = useFleetLayout((state) => state.toggle)
  if (!show) return null
  return (
    <div className="flex w-6 shrink-0 flex-col items-center border-r border-[#2b2b31] bg-[#121216] pt-2">
      <button
        type="button"
        onClick={() => toggle('sidebar')}
        aria-label="Mostrar barra lateral"
        title="Mostrar barra lateral"
        className="rounded px-1 text-sm text-[#999999] hover:bg-[#222227] hover:text-[#d4d4d4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]"
      >
        »
      </button>
    </div>
  )
}
