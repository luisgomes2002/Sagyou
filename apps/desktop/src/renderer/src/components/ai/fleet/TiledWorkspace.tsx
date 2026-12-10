// "Lado a lado": agent sessions and plain terminals on screen at once, dividing
// the space like a tiling window manager (spec docs/specs/2026-12-09-terminal-fleet.md).
// A pane is keyed by its session, so a change of layout never rebuilds a terminal.
import { useEffect, useRef, useState } from 'react'
import { AgentTerminal, InteractiveTerminal } from '../AgentTerminal'
import { ConfirmDialog } from '../../ConfirmDialog'
import { AttentionPanel } from './AttentionPanel'
import { Inspector } from './Inspector'
import type { Harness } from './NewSessionPanel'
import type { SessionItem } from './SessionTabs'
import type { CodeAgentRunUI } from './useCodeAgentRuns'
import type { ShellTerminalView } from './useShellTerminals'
import { allHidden, useFleetLayout } from './fleetLayout'
import { neighbor, tileLayout, visiblePanes, type Direction } from './tiling'

const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down'
}

const small =
  'shrink-0 rounded px-1.5 text-[11px] text-[#999999] hover:bg-[#222227] hover:text-[#d4d4d4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]'

interface Props {
  /** The agent sessions and plain terminals, in tab order. */
  sessions: SessionItem[]
  activeKey: string
  onActivate: (key: string) => void
  runs: CodeAgentRunUI[]
  terminals: ShellTerminalView[]
  harnesses: Harness[]
  projectNameOf: (run: CodeAgentRunUI) => string
  onApprove: (runId: string, approvalId: string, approved: boolean) => void
  onTerminalInput: (runId: string, input: string) => Promise<void>
  onTerminalResize: (runId: string, cols: number, rows: number) => Promise<void>
  onNewTerminal: () => void
  /** Why the last "new terminal" did not open. */
  error: string
}

function ShellPane({ id, focused }: { id: string; focused: boolean }): React.JSX.Element {
  return (
    <InteractiveTerminal
      log=""
      running
      runId={id}
      focused={focused}
      onInput={async (data) => {
        await window.electronAPI.terminals.input(id, data)
      }}
      onResize={async (cols, rows) => {
        await window.electronAPI.terminals.resize(id, cols, rows)
      }}
    />
  )
}

export function TiledWorkspace({
  sessions,
  activeKey,
  onActivate,
  runs,
  terminals,
  harnesses,
  projectNameOf,
  onApprove,
  onTerminalInput,
  onTerminalResize,
  onNewTerminal,
  error
}: Props): React.JSX.Element {
  const headersHidden = useFleetLayout(allHidden)
  const detailsHidden = useFleetLayout((state) => state.hidden.details)
  const [zoomed, setZoomed] = useState(false)
  const [closing, setClosing] = useState<string | null>(null)

  const previous = useRef<{ shown: string[]; active?: string }>({ shown: [] })
  const keys = sessions.map((session) => session.key)
  // eslint-disable-next-line react-hooks/refs
  const shown = visiblePanes(keys, activeKey, previous.current.shown, previous.current.active)
  useEffect(() => {
    previous.current = { shown, active: activeKey }
  })

  const onScreen = zoomed ? shown.filter((key) => key === activeKey) : shown
  const layout = tileLayout(onScreen.length)

  // Held in a ref so the one window listener always sees what is on screen now.
  const keyboard = useRef({ onScreen, layout, activeKey, onActivate, onNewTerminal })
  useEffect(() => {
    keyboard.current = { onScreen, layout, activeKey, onActivate, onNewTerminal }
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const now = keyboard.current
      const direction = ARROWS[event.key]
      if (event.altKey && !event.ctrlKey && !event.shiftKey && direction) {
        event.preventDefault()
        const from = Math.max(now.onScreen.indexOf(now.activeKey), 0)
        now.onActivate(now.onScreen[neighbor(now.layout.tiles, from, direction)])
      } else if (event.ctrlKey && event.shiftKey && event.code === 'Enter') {
        event.preventDefault()
        now.onNewTerminal()
      } else if (event.ctrlKey && event.shiftKey && event.code === 'KeyM') {
        event.preventDefault()
        setZoomed((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const activeRun = runs.find((run) => `run:${run.id}` === activeKey)

  return (
    <div className="flex h-full min-h-0 flex-col">
      {error && (
        <p role="alert" className="shrink-0 px-3 py-1 text-xs text-[#ec6a6a]">
          {error}
        </p>
      )}
      <div className="flex min-h-0 flex-1">
        <div
          className="terminal-grid grid min-h-0 min-w-0 flex-1 gap-2 p-2"
          style={{
            gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`
          }}
        >
          {onScreen.map((key, index) => {
            const session = sessions.find((item) => item.key === key)!
            const run = runs.find((item) => `run:${item.id}` === key)
            const terminal = terminals.find((item) => item.id === key)
            const active = key === activeKey
            const tile = layout.tiles[index]
            return (
              <div
                key={key}
                role="group"
                aria-label={`Painel ${session.title}`}
                aria-current={active ? 'true' : undefined}
                onPointerDownCapture={() => onActivate(key)}
                onFocusCapture={() => onActivate(key)}
                style={{
                  gridColumn: tile.column,
                  gridRow: `${tile.row} / span ${tile.rowSpan}`
                }}
                className={`flex min-h-0 min-w-0 flex-col overflow-hidden border-2 ${
                  active ? 'border-[#a080f0]' : 'border-[#2b2b31]'
                }`}
              >
                {!headersHidden && (
                  <div className="flex shrink-0 items-center gap-2 bg-[#121216] px-2 py-0.5">
                    <span className="shrink-0 truncate text-[11px] font-medium text-[#d4d4d4]">
                      {session.title}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[10px] text-[#8a8a92]">
                      {session.subtitle}
                    </span>
                    {active && run && detailsHidden && (
                      <button
                        type="button"
                        onClick={() => useFleetLayout.getState().toggle('details')}
                        className={small}
                      >
                        Mostrar detalhes
                      </button>
                    )}
                    {terminal && (
                      <button
                        type="button"
                        onClick={() => setClosing(key)}
                        aria-label="Fechar terminal"
                        title="Fechar terminal"
                        className={small}
                      >
                        ×
                      </button>
                    )}
                  </div>
                )}
                {run && <AttentionPanel run={run} onApprove={onApprove} />}
                {terminal && <ShellPane id={terminal.id} focused={active} />}
                {run &&
                  (run.interactive ? (
                    <InteractiveTerminal
                      log={run.log}
                      running
                      runId={run.id}
                      focused={active}
                      onInput={(input) => onTerminalInput(run.id, input)}
                      onResize={(cols, rows) => onTerminalResize(run.id, cols, rows)}
                      initialCols={run.terminalCols}
                      initialRows={run.terminalRows}
                    />
                  ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto">
                      <AgentTerminal log={run.log} running />
                    </div>
                  ))}
              </div>
            )
          })}
        </div>
        {activeRun && !detailsHidden && (
          <Inspector
            run={activeRun}
            harness={harnesses.find((item) => item.id === activeRun.harness)}
            projectName={projectNameOf(activeRun)}
          />
        )}
      </div>
      <ConfirmDialog
        open={closing !== null}
        title="Fechar este terminal?"
        message="O que estiver rodando nele será encerrado."
        confirmLabel="Fechar"
        onCancel={() => setClosing(null)}
        onConfirm={() => {
          if (closing) void window.electronAPI.terminals.close(closing)
          setClosing(null)
        }}
      />
    </div>
  )
}
