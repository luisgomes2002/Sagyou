// One xterm per live PTY, kept for as long as that PTY runs — not for as long
// as its panel is on screen. Main only keeps the last few KB of raw output, and
// for a full-screen CLI (Codex, Claude Code) that tail starts in the middle of a
// redraw: rebuilding the terminal from it on every session switch showed a blank
// or scrambled screen until the CLI happened to repaint. A hidden terminal keeps
// parsing its stream, so showing it again is just re-attaching its element.

import { sessionShortcut, viewShortcut } from '../../utils/shortcuts'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { isServerTerminalId } from '../../utils/rcServers'
import { useFleetLayout } from './fleet/fleetLayout'
import { useTerminalAppearance } from '../../hooks/useTerminalAppearance'

export interface LiveTerminal {
  terminal: Terminal
  fit: FitAddon
  /** Owned by the terminal, moved between panels; xterm can only `open` once. */
  element: HTMLDivElement
  /** Resolves once the reconnect snapshot is written; resizes wait for it. */
  ready: Promise<void>
  connected: boolean
}

type Entry = LiveTerminal & { opened: boolean; pending: string[] | null }

const live = new Map<string, Entry>()
let unsubscribe: (() => void) | null = null

/** Write without yanking a user who scrolled back to read. */
function writePreservingScroll(terminal: Terminal, data: string): void {
  if (!data) return
  const viewport = terminal.buffer.active.viewportY
  const scrolledUp = viewport < terminal.buffer.active.baseY
  terminal.write(data, () => {
    if (scrolledUp) terminal.scrollToLine(Math.min(viewport, terminal.buffer.active.baseY))
  })
}

/** One listener for every terminal, so N sessions don't add N IPC listeners. */
function listen(): void {
  if (unsubscribe) return
  const receive = (id: string, chunk: string): void => {
    const session = live.get(id)
    if (!session) return
    if (session.pending) session.pending.push(chunk)
    else writePreservingScroll(session.terminal, chunk)
  }
  const api = window.electronAPI.ai.codeAgent
  const offOutput = api.onOutput(({ runId, chunk }) => receive(runId, chunk))
  const offExit = api.onExit(({ runId }) => disposeLiveTerminal(runId))
  // Remote Control servers' terminals (`server:<projectId>`) share this map;
  // their exit only comes when the server is gone for good, not on a restart.
  const servers = window.electronAPI.rcServers
  const offServerOutput = servers?.onOutput(({ id, chunk }) => receive(id, chunk))
  const offServerExit = servers?.onExit(({ id }) => disposeLiveTerminal(id))
  // Plain terminals (`shell:<uuid>`) too.
  const shells = window.electronAPI.terminals
  const offShellOutput = shells?.onOutput(({ id, chunk }) => receive(id, chunk))
  const offShellExit = shells?.onExit(({ id }) => disposeLiveTerminal(id))
  unsubscribe = () => {
    offOutput()
    offExit()
    offServerOutput?.()
    offServerExit?.()
    offShellOutput?.()
    offShellExit?.()
  }
}

/** Main's buffer of a terminal: servers and plain terminals have their own channels. */
function reconnect(
  id: string
): Promise<{ success: boolean; log?: string; cols?: number; rows?: number } | undefined> {
  if (isServerTerminalId(id)) {
    return Promise.resolve(window.electronAPI.rcServers?.terminalReconnect?.(id))
  }
  if (id.startsWith('shell:')) {
    return Promise.resolve(window.electronAPI.terminals?.reconnect(id))
  }
  return Promise.resolve(window.electronAPI.ai.codeAgent.terminalReconnect?.(id))
}

// The look of a Linux terminal (spec docs/specs/2026-12-09-terminal-fleet.md):
// whatever monospace font is installed, and the Tango palette.
const FONT_FAMILY =
  '"JetBrains Mono", "Ubuntu Mono", "DejaVu Sans Mono", "Liberation Mono", "Cascadia Mono", Consolas, monospace'

const THEME = {
  background: '#101014',
  foreground: '#d3d7cf',
  cursor: '#d3d7cf',
  selectionBackground: '#4a4a55',
  black: '#2e3436',
  red: '#cc0000',
  green: '#4e9a06',
  yellow: '#c4a000',
  blue: '#3465a4',
  magenta: '#75507b',
  cyan: '#06989a',
  white: '#d3d7cf',
  brightBlack: '#555753',
  brightRed: '#ef2929',
  brightGreen: '#8ae234',
  brightYellow: '#fce94f',
  brightBlue: '#729fcf',
  brightMagenta: '#ad7fa8',
  brightCyan: '#34e2e2',
  brightWhite: '#eeeeec'
}

/** The selection, or everything the terminal holds when nothing is selected. */
export function copyTerminal(terminal: Terminal): void {
  let text = terminal.getSelection()
  if (!text) {
    terminal.selectAll()
    text = terminal.getSelection().trimEnd()
    terminal.clearSelection()
  }
  if (text) void navigator.clipboard.writeText(text)
}

/**
 * Ctrl+Shift+C copies; Ctrl+Shift+F and Ctrl+Shift+W belong to the screen, and so do the pane
 * shortcuts while the grid is up. Everything else is the program's.
 */
function handleKeys(terminal: Terminal): void {
  terminal.attachCustomKeyEventHandler((event) => {
    // Screens and sessions are switched by the app, even with the cursor here.
    if (viewShortcut(event) || sessionShortcut(event)) return false
    const tiling = useFleetLayout.getState().tiling
    if (
      tiling &&
      event.altKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      event.key?.startsWith('Arrow')
    )
      return false
    if (!event.ctrlKey || !event.shiftKey) return true
    if (event.code === 'KeyC') {
      event.preventDefault()
      if (event.type === 'keydown') copyTerminal(terminal)
      return false
    }
    if (tiling && (event.code === 'Enter' || event.code === 'KeyM')) return false
    return event.code !== 'KeyF' && event.code !== 'KeyW'
  })
}

/** The terminal of a run, created (and reconnected to main's buffer) on first use. */
export function acquireLiveTerminal(
  runId: string,
  options: { cols?: number; rows?: number; fallbackLog: string }
): LiveTerminal {
  const existing = live.get(runId)
  if (existing) return existing
  listen()

  // A see-through window: xterm paints nothing behind the text, CSS paints the surface.
  const seeThrough = useTerminalAppearance.getState().active !== 'solid'
  const terminal = new Terminal({
    // Left out when unknown: xterm rejects an explicit `undefined`.
    ...(options.cols && options.rows ? { cols: options.cols, rows: options.rows } : {}),
    cursorBlink: true,
    cursorStyle: 'block',
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    lineHeight: 1.2,
    scrollback: 10_000,
    theme: seeThrough ? { ...THEME, background: '#10101400' } : THEME,
    allowTransparency: seeThrough
  })
  const fit = new FitAddon()
  terminal.loadAddon(fit)
  handleKeys(terminal)
  const element = document.createElement('div')
  element.style.width = '100%'
  element.style.height = '100%'

  let markReady = (): void => {}
  const session: Entry = {
    terminal,
    fit,
    element,
    ready: new Promise<void>((resolve) => (markReady = resolve)),
    connected: false,
    opened: false,
    // Chunks that arrive before the snapshot. Main answers the reconnect after
    // sending every chunk already in its buffer, so on success they are in the
    // snapshot and are dropped; without a snapshot they are all we have.
    pending: []
  }
  live.set(runId, session)

  const connect = (snapshot: { log?: string; cols?: number; rows?: number } | null): void => {
    if (live.get(runId) !== session) return
    const pending = session.pending ?? []
    session.pending = null
    if (snapshot) {
      if (snapshot.cols && snapshot.rows) terminal.resize(snapshot.cols, snapshot.rows)
      writePreservingScroll(terminal, snapshot.log ?? '')
    } else {
      writePreservingScroll(terminal, options.fallbackLog + pending.join(''))
    }
    session.connected = true
    markReady()
  }
  void reconnect(runId)
    .then((result) => connect(result?.success ? result : null))
    .catch(() => connect(null))

  return session
}

/** Show a run's terminal inside `host`; the returned function hides it again. */
export function attachLiveTerminal(session: LiveTerminal, host: HTMLElement): () => void {
  const entry = session as Entry
  host.appendChild(session.element)
  if (!entry.opened) {
    session.terminal.open(session.element)
    entry.opened = true
  } else {
    session.terminal.refresh(0, session.terminal.rows - 1)
  }
  return () => {
    if (session.element.parentElement === host) host.removeChild(session.element)
  }
}

export function disposeLiveTerminal(runId: string): void {
  const session = live.get(runId)
  if (!session) return
  live.delete(runId)
  session.element.remove()
  session.terminal.dispose()
}

/** For tests: forget every terminal and the shared IPC listener. */
export function disposeAllLiveTerminals(): void {
  for (const runId of [...live.keys()]) disposeLiveTerminal(runId)
  unsubscribe?.()
  unsubscribe = null
}
