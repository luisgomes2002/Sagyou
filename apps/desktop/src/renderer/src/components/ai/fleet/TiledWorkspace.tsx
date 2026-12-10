// Agent sessions and plain terminals side by side, as the user dragged them (spec
// docs/specs/2026-12-09-terminal-fleet.md). The panes are a flat list keyed by
// session and placed by percentages, so a new split never rebuilds a terminal.
import { useEffect, useRef, useState } from 'react'
import { AgentTerminal, InteractiveTerminal } from '../AgentTerminal'
import { AttentionPanel } from './AttentionPanel'
import { Inspector } from './Inspector'
import type { Harness } from './NewSessionPanel'
import type { SessionItem } from './SessionTabs'
import type { CodeAgentRunUI } from './useCodeAgentRuns'
import type { ShellTerminalView } from './useShellTerminals'
import { allHidden, useFleetLayout } from './fleetLayout'
import { DetailsRail } from './LayoutControls'
import { leaves, neighbor, paneRects, type Direction, type SplitNode } from './tiling'

const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down'
}

interface Props {
  /** The agent sessions and plain terminals. */
  sessions: SessionItem[]
  split: SplitNode
  activeKey: string
  onActivate: (key: string) => void
  /** A pane title is being dragged, to another place or back to the tabs. */
  onDragStart: (key: string) => void
  onDragEnd: () => void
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
  split,
  activeKey,
  onActivate,
  onDragStart,
  onDragEnd,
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
  const [zoomedByUser, setZoomed] = useState(false)
  // Another split on screen (no pane in common) starts at its normal size.
  const keys = leaves(split)
  const [shown, setShown] = useState(keys)
  if (keys.join() !== shown.join()) {
    setShown(keys)
    if (!keys.some((key) => shown.includes(key))) setZoomed(false)
  }
  // A card is never hidden: another pane asking for an answer undoes the zoom.
  const elsewhere = runs.some(
    (run) =>
      `run:${run.id}` !== activeKey &&
      leaves(split).includes(`run:${run.id}`) &&
      (run.approvals.length > 0 || run.questions.length > 0)
  )
  const zoomed = zoomedByUser && !elsewhere

  const panes = zoomed
    ? [{ key: activeKey, x: 0, y: 0, width: 100, height: 100 }]
    : paneRects(split)

  // Held in a ref so the one window listener always sees what is on screen now.
  const keyboard = useRef({ split, activeKey, onActivate, onNewTerminal })
  useEffect(() => {
    keyboard.current = { split, activeKey, onActivate, onNewTerminal }
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const now = keyboard.current
      const direction = ARROWS[event.key]
      if (event.altKey && !event.ctrlKey && !event.shiftKey && direction) {
        event.preventDefault()
        now.onActivate(neighbor(now.split, now.activeKey, direction))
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
        <div className="terminal-grid relative min-h-0 min-w-0 flex-1">
          {panes.map((rect) => {
            const session = sessions.find((item) => item.key === rect.key)
            if (!session) return null
            const run = runs.find((item) => `run:${item.id}` === rect.key)
            const terminal = terminals.find((item) => item.id === rect.key)
            const active = rect.key === activeKey
            return (
              <div
                key={rect.key}
                role="group"
                aria-label={`Painel ${session.title}`}
                aria-current={active ? 'true' : undefined}
                onPointerDownCapture={() => onActivate(rect.key)}
                onFocusCapture={() => onActivate(rect.key)}
                style={{
                  left: `${rect.x}%`,
                  top: `${rect.y}%`,
                  width: `${rect.width}%`,
                  height: `${rect.height}%`
                }}
                className="absolute flex p-1"
              >
                <div
                  className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border ${
                    active ? 'border-[#55555f]' : 'border-[#222227]'
                  }`}
                >
                  {!headersHidden && (
                    <div
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('application/x-sagyou-session', rect.key)
                        // Later: the drop area lands on top of this title, and Chrome
                        // cancels a drag whose source is covered while it starts.
                        const key = rect.key
                        setTimeout(() => onDragStart(key), 0)
                      }}
                      onDragEnd={onDragEnd}
                      title="Arraste para mover, ou de volta às abas para tirar daqui"
                      className="flex shrink-0 cursor-grab items-center gap-2 bg-[#121216] px-2 py-0.5"
                    >
                      <span
                        className={`shrink-0 truncate text-[11px] font-medium ${
                          active ? 'text-[#d4d4d4]' : 'text-[#8a8a92]'
                        }`}
                      >
                        {session.title}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[10px] text-[#8a8a92]">
                        {session.subtitle}
                      </span>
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
        {activeRun && <DetailsRail />}
      </div>
    </div>
  )
}
