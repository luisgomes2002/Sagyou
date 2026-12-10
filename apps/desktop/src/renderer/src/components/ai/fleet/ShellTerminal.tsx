import { useCallback } from 'react'
import { InteractiveTerminal } from '../AgentTerminal'
import type { ShellTerminalView } from './useShellTerminals'

/** A plain terminal alone on screen: just the terminal. Its tab names it and closes it. */
export function ShellTerminal({ terminal }: { terminal: ShellTerminalView }): React.JSX.Element {
  const { id } = terminal
  const onInput = useCallback(
    async (data: string): Promise<void> => {
      await window.electronAPI.terminals.input(id, data)
    },
    [id]
  )
  const onResize = useCallback(
    async (cols: number, rows: number): Promise<void> => {
      await window.electronAPI.terminals.resize(id, cols, rows)
    },
    [id]
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <InteractiveTerminal
        log=""
        running
        runId={id}
        focused
        onInput={onInput}
        onResize={onResize}
        ariaLabel={`Terminal ${terminal.number}`}
      />
    </div>
  )
}
