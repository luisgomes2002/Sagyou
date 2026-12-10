// What shows behind the terminal text (spec docs/specs/2026-12-09-terminal-fleet.md).
// The kind of background belongs to the window, so it applies on the next launch;
// the opacity is painted by CSS and changes at once.
import { useEffect } from 'react'
import { create } from 'zustand'

export type TerminalBackground = 'solid' | 'transparent' | 'acrylic'

interface TerminalAppearanceState {
  /** What the user picked. */
  choice: TerminalBackground
  /** What the window on screen was created with. */
  active: TerminalBackground
  options: TerminalBackground[]
  platform: string
  /** 50–100. */
  opacity: number
  load: () => void
  setChoice: (choice: TerminalBackground) => void
  setOpacity: (opacity: number) => void
}

function paint(active: TerminalBackground, opacity: number): void {
  document.documentElement.style.setProperty(
    '--terminal-alpha',
    String(active === 'solid' ? 1 : opacity / 100)
  )
}

export const useTerminalAppearance = create<TerminalAppearanceState>((set, get) => ({
  choice: 'solid',
  active: 'solid',
  options: ['solid'],
  platform: '',
  opacity: 100,
  load: () => {
    void window.electronAPI?.desktop
      ?.getPrefs()
      .then((prefs) => {
        if (!prefs?.terminalBackgrounds) return
        set({
          choice: prefs.terminalBackground,
          active: prefs.terminalBackgroundActive,
          options: prefs.terminalBackgrounds,
          platform: prefs.platform,
          opacity: prefs.terminalOpacity
        })
        paint(prefs.terminalBackgroundActive, prefs.terminalOpacity)
      })
      .catch(() => {})
  },
  setChoice: (choice) => {
    set({ choice })
    void window.electronAPI.desktop.setPrefs({ terminalBackground: choice })
  },
  setOpacity: (opacity) => {
    set({ opacity })
    paint(get().active, opacity)
    void window.electronAPI.desktop.setPrefs({ terminalOpacity: opacity })
  }
}))

/**
 * Empties the surfaces behind the terminals, only while a session is on screen.
 * Leaving the screen (or locking, which unmounts it) makes the app opaque again.
 */
export function useSeeThrough(session: boolean): void {
  const active = useTerminalAppearance((state) => state.active)
  useEffect(() => {
    if (!session || active === 'solid') return
    document.documentElement.setAttribute('data-see-through', 'true')
    return () => document.documentElement.removeAttribute('data-see-through')
  }, [session, active])
}
