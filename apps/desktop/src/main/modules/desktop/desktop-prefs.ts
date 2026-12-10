import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'

export const IDLE_LOCK_OPTIONS = [0, 5, 15, 30, 60] as const
export type IdleLockMinutes = (typeof IDLE_LOCK_OPTIONS)[number]

/**
 * Preferences of this machine only: the tray, the automatic lock, the one-time
 * tray notice and how the Sessões de código screen looks. Outside SQLite (persistAll empties `settings` on a
 * session's first save) and outside every backup and sync.
 */
export interface DesktopPrefs {
  closeToTray: boolean
  /** 0 = never. */
  idleLockMinutes: IdleLockMinutes
  lockOnSystemLock: boolean
  trayNoticeShown: boolean
  /** What the Sessões de código screen hides, to give the terminal room. */
  fleetHidden: FleetHidden
  /** What is behind the terminal text; the window is only created so on the next launch. */
  terminalBackground: TerminalBackground
  /** Percentage of the terminal background that is painted, 50–100. */
  terminalOpacity: number
}

export interface FleetHidden {
  sidebar: boolean
  tabs: boolean
  details: boolean
}

export const TERMINAL_BACKGROUNDS = ['solid', 'transparent', 'acrylic'] as const
export type TerminalBackground = (typeof TERMINAL_BACKGROUNDS)[number]

/**
 * What this system can draw (verified in apps/desktop/scripts/transparency-check).
 * Acrylic is Windows 11 22H2 and later; macOS could not be tested.
 */
export function terminalBackgrounds(
  platform: NodeJS.Platform,
  release: string
): TerminalBackground[] {
  if (platform === 'linux') return ['solid', 'transparent']
  if (platform !== 'win32') return ['solid']
  return Number(release.split('.')[2]) >= 22621
    ? ['solid', 'transparent', 'acrylic']
    : ['solid', 'transparent']
}

export function usableBackground(
  choice: TerminalBackground,
  platform: NodeJS.Platform,
  release: string
): TerminalBackground {
  return terminalBackgrounds(platform, release).includes(choice) ? choice : 'solid'
}

/** What `desktop:prefs:get` answers: the prefs plus what the OS knows. */
export type DesktopPrefsView = DesktopPrefs & {
  platform: NodeJS.Platform
  /** The Windows login item ("Iniciar com o Windows"); always false elsewhere. */
  openAtLogin: boolean
  terminalBackgrounds: TerminalBackground[]
  /** What the window on screen was created with (fixed until restart). */
  terminalBackgroundActive: TerminalBackground
}

export function desktopPrefsFileName(isDev: boolean): string {
  return isDev ? 'desktop-prefs-dev.json' : 'desktop-prefs.json'
}

/** Linux and macOS keep the old close: many Linux desktops show no tray icon. */
export function defaultDesktopPrefs(platform: NodeJS.Platform): DesktopPrefs {
  return {
    closeToTray: platform === 'win32',
    idleLockMinutes: 15,
    lockOnSystemLock: true,
    trayNoticeShown: false,
    fleetHidden: { sidebar: false, tabs: false, details: false },
    terminalBackground: 'solid',
    terminalOpacity: 100
  }
}

function normalizeFleetHidden(raw: unknown): FleetHidden {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    sidebar: value.sidebar === true,
    tabs: value.tabs === true,
    details: value.details === true
  }
}

const validOpacity = (value: unknown): boolean =>
  Number.isInteger(value) && (value as number) >= 50 && (value as number) <= 100

export function normalizeDesktopPrefs(raw: unknown, platform: NodeJS.Platform): DesktopPrefs {
  const defaults = defaultDesktopPrefs(platform)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaults
  const value = raw as Record<string, unknown>
  const bool = (key: keyof DesktopPrefs): boolean =>
    typeof value[key] === 'boolean' ? (value[key] as boolean) : (defaults[key] as boolean)
  return {
    closeToTray: bool('closeToTray'),
    idleLockMinutes: IDLE_LOCK_OPTIONS.includes(value.idleLockMinutes as IdleLockMinutes)
      ? (value.idleLockMinutes as IdleLockMinutes)
      : defaults.idleLockMinutes,
    lockOnSystemLock: bool('lockOnSystemLock'),
    trayNoticeShown: bool('trayNoticeShown'),
    fleetHidden: normalizeFleetHidden(value.fleetHidden),
    terminalBackground: TERMINAL_BACKGROUNDS.includes(
      value.terminalBackground as TerminalBackground
    )
      ? (value.terminalBackground as TerminalBackground)
      : defaults.terminalBackground,
    terminalOpacity: validOpacity(value.terminalOpacity)
      ? (value.terminalOpacity as number)
      : defaults.terminalOpacity
  }
}

export function loadDesktopPrefs(
  dir: string,
  isDev: boolean,
  platform: NodeJS.Platform
): DesktopPrefs {
  const path = join(dir, desktopPrefsFileName(isDev))
  if (!existsSync(path)) return defaultDesktopPrefs(platform)
  try {
    return normalizeDesktopPrefs(JSON.parse(readFileSync(path, 'utf-8')), platform)
  } catch {
    return defaultDesktopPrefs(platform)
  }
}

/** Reads, merges, normalizes and writes atomically; returns what was stored. */
export function saveDesktopPrefs(
  dir: string,
  isDev: boolean,
  platform: NodeJS.Platform,
  patch: Partial<DesktopPrefs>
): DesktopPrefs {
  const next = normalizeDesktopPrefs(
    { ...loadDesktopPrefs(dir, isDev, platform), ...patch },
    platform
  )
  mkdirSync(dir, { recursive: true })
  const path = join(dir, desktopPrefsFileName(isDev))
  const tmp = `${path}.tmp`
  writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf-8')
  renameSync(tmp, path)
  return next
}
