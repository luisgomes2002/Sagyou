// What the Sessões de código screen hides to give the terminal room (spec
// docs/specs/2026-12-09-terminal-fleet.md). Remembered on this PC only
// (desktop-prefs.json), never in the synced store.
import { create } from 'zustand'

export type FleetPart = 'sidebar' | 'tabs' | 'details'
export type FleetHidden = Record<FleetPart, boolean>

const NOTHING: FleetHidden = { sidebar: false, tabs: false, details: false }
const EVERYTHING: FleetHidden = { sidebar: true, tabs: true, details: true }

interface FleetLayoutState {
  hidden: FleetHidden
  /** Several terminals on screen at once ("Lado a lado"). */
  tiled: boolean
  toggleTiled: () => void
  /** The grid is on screen now, so the pane shortcuts are the screen's, not the program's. */
  tiling: boolean
  /** A session is on screen. Without one there is no terminal to give room to. */
  showingSession: boolean
  /** Sessions waiting for an answer, told on the button that brings the bars back. */
  waiting: number
  load: () => void
  toggle: (part: FleetPart) => void
  /** All hidden: show all. Otherwise hide all. */
  toggleAll: () => void
  showAll: () => void
}

export const useFleetLayout = create<FleetLayoutState>((set, get) => {
  const save = (hidden: FleetHidden): void => {
    set({ hidden })
    void window.electronAPI?.desktop?.setPrefs({ fleetHidden: hidden })
  }
  return {
    hidden: NOTHING,
    tiled: false,
    tiling: false,
    toggleTiled: () => {
      const tiled = !get().tiled
      set({ tiled })
      void window.electronAPI?.desktop?.setPrefs({ fleetTiled: tiled })
    },
    showingSession: false,
    waiting: 0,
    load: () => {
      void window.electronAPI.desktop
        ?.getPrefs()
        .then((prefs) => {
          if (prefs?.fleetHidden) set({ hidden: prefs.fleetHidden })
          if (prefs) set({ tiled: prefs.fleetTiled === true })
        })
        .catch(() => {})
    },
    toggle: (part) => save({ ...get().hidden, [part]: !get().hidden[part] }),
    toggleAll: () => save(allHidden(get()) ? NOTHING : EVERYTHING),
    showAll: () => save(NOTHING)
  }
})

/** With the three bars hidden, the session header goes too. */
export function allHidden({
  hidden,
  showingSession
}: {
  hidden: FleetHidden
  showingSession: boolean
}): boolean {
  return showingSession && hidden.sidebar && hidden.tabs && hidden.details
}

export function isSidebarHidden(
  state: { hidden: FleetHidden; showingSession: boolean },
  view: string
): boolean {
  return view === 'ai' && state.showingSession && state.hidden.sidebar
}
