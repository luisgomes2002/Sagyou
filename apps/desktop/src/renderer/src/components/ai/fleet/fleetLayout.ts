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
  /** A split is on screen, so the pane shortcuts are the screen's, not the program's. */
  tiling: boolean
  /** A session is on screen. Without one there is no terminal to give room to. */
  showingSession: boolean
  /** What was hidden before Ctrl+Shift+F hid everything; null when it did not. */
  beforeAll: FleetHidden | null
  /** Sessions waiting for an answer, told on the button that brings the bars back. */
  waiting: number
  load: () => void
  toggle: (part: FleetPart) => void
  /** All hidden: back to how it was. Otherwise hide all. */
  toggleAll: () => void
  showAll: () => void
}

export const useFleetLayout = create<FleetLayoutState>((set, get) => {
  const save = (hidden: FleetHidden): void => {
    set({ hidden })
    void window.electronAPI?.desktop?.setPrefs({ fleetHidden: hidden })
  }
  // What was hidden before everything went away, so coming back restores it (a
  // sidebar kept collapsed stays collapsed). Lost on restart: then all is shown.
  const restore = (): void => {
    save(get().beforeAll ?? NOTHING)
    set({ beforeAll: null })
  }
  return {
    hidden: NOTHING,
    beforeAll: null,
    tiling: false,
    showingSession: false,
    waiting: 0,
    load: () => {
      void window.electronAPI.desktop
        ?.getPrefs()
        .then((prefs) => {
          if (prefs?.fleetHidden) set({ hidden: prefs.fleetHidden })
        })
        .catch(() => {})
    },
    toggle: (part) => save({ ...get().hidden, [part]: !get().hidden[part] }),
    toggleAll: () => {
      if (allHidden(get())) return restore()
      set({ beforeAll: get().hidden })
      save(EVERYTHING)
    },
    showAll: restore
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

/** Wide, only icons, or gone (everything hidden, to give a session the whole window). */
export function sidebarMode(
  state: { hidden: FleetHidden; showingSession: boolean; beforeAll?: FleetHidden | null },
  view: string
): 'full' | 'icons' | 'none' {
  if (view === 'ai' && allHidden(state)) return 'none'
  // Hiding everything is for the sessions screen: elsewhere the sidebar is as it was.
  const sidebar = view !== 'ai' && state.beforeAll ? state.beforeAll.sidebar : state.hidden.sidebar
  return sidebar ? 'icons' : 'full'
}
