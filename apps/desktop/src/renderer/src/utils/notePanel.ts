import { NOTE_PANEL_MAX_WIDTH, NOTE_PANEL_MIN_WIDTH } from '@sagyou/core/types'

/** Fraction of the Canvas area the note panel takes when nothing was chosen. */
export const NOTE_PANEL_DEFAULT = 0.5
/** Below this Canvas width the panel takes the whole area, as the old modal did. */
export const NOTE_PANEL_NARROW_PX = 900
/** Keyboard step of the divider. */
export const NOTE_PANEL_STEP = 0.05
/** Wait after the last typed character before the text is written to the store. */
export const NOTE_AUTOSAVE_MS = 1500

export type NotePanelLayout = { mode: 'split' | 'full'; panelWidth: number }

function clampFraction(value: number): number {
  return Math.min(NOTE_PANEL_MAX_WIDTH, Math.max(NOTE_PANEL_MIN_WIDTH, value))
}

/** Longest wait for the closing animation before the panel is removed anyway. */
export const NOTE_PANEL_CLOSE_FALLBACK_MS = 400

/** False with "reduce motion" (app or system) and where there is no media query (tests). */
export function canAnimateNotePanel(reduceMotion: boolean): boolean {
  if (reduceMotion) return false
  const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  return !!query && !query.matches
}

/** A saved width is used only inside 0.3–0.5; anything else is the default. */
export function resolveNotePanelFraction(value: number | undefined): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < NOTE_PANEL_MIN_WIDTH ||
    value > NOTE_PANEL_MAX_WIDTH
  )
    return NOTE_PANEL_DEFAULT
  return value
}

export function notePanelLayout(areaWidth: number, fraction: number | undefined): NotePanelLayout {
  if (areaWidth < NOTE_PANEL_NARROW_PX) return { mode: 'full', panelWidth: areaWidth }
  return { mode: 'split', panelWidth: Math.round(areaWidth * resolveNotePanelFraction(fraction)) }
}

/** The panel sits on the right, so its width runs from the pointer to the area's right edge. */
export function fractionFromPointer(areaLeft: number, areaWidth: number, pointerX: number): number {
  if (!(areaWidth > 0)) return NOTE_PANEL_DEFAULT
  return clampFraction((areaLeft + areaWidth - pointerX) / areaWidth)
}

export function stepFraction(current: number, direction: -1 | 1): number {
  return clampFraction(Math.round((current + direction * NOTE_PANEL_STEP) * 100) / 100)
}
