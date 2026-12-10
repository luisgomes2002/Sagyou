import { useCallback, useState } from 'react'
import { InteractiveTerminal } from '../AgentTerminal'
import { ConfirmDialog } from '../../ConfirmDialog'
import type { ShellTerminalView } from './useShellTerminals'
import { allHidden, useFleetLayout } from './fleetLayout'
import { ShowBarsButton } from './LayoutControls'

/** A plain terminal's tab: one header line and the terminal. No agent, diff or inspector. */
export function ShellTerminal({ terminal }: { terminal: ShellTerminalView }): React.JSX.Element {
  const { id } = terminal
  const [confirming, setConfirming] = useState(false)
  const headerHidden = useFleetLayout(allHidden)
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
      {!headerHidden && (
        <header className="flex min-w-0 shrink-0 items-center gap-3 border-b border-[#2b2b31] px-4 py-1.5">
          <h2 className="shrink-0 text-sm font-semibold text-[#d4d4d4]">
            Terminal {terminal.number}
          </h2>
          <p className="min-w-0 flex-1 truncate text-xs text-[#999999]">{terminal.folder}</p>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="shrink-0 rounded-md bg-[#2a2a30] px-2.5 py-1 text-xs text-[#d4d4d4] hover:bg-[#303036] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a080f0]"
          >
            Fechar terminal
          </button>
          <ShowBarsButton />
        </header>
      )}
      <InteractiveTerminal
        log=""
        running
        runId={id}
        onInput={onInput}
        onResize={onResize}
        ariaLabel={`Terminal ${terminal.number}`}
      />
      <ConfirmDialog
        open={confirming}
        title="Fechar este terminal?"
        message="O que estiver rodando nele será encerrado."
        confirmLabel="Fechar"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          void window.electronAPI.terminals.close(id)
        }}
      />
    </div>
  )
}
