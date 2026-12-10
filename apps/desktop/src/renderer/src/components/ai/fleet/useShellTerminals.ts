// The plain terminals main runs (spec docs/specs/2026-12-09-terminal-fleet.md).
// Main owns them; the screen only mirrors the list, so a reload finds them again.
import { useCallback, useEffect, useState } from 'react'

export type ShellTerminalView = Awaited<
  ReturnType<typeof window.electronAPI.terminals.list>
>[number]

export function useShellTerminals(): {
  terminals: ShellTerminalView[]
  loaded: boolean
  /** The new terminal, or the reason it did not open. */
  open: (request: {
    projectId: string | null
    rootPath: string
  }) => ReturnType<typeof window.electronAPI.terminals.open>
} {
  const [terminals, setTerminals] = useState<ShellTerminalView[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const api = window.electronAPI.terminals
    let live = true
    const off = api?.onChanged((list) => setTerminals(list))
    void Promise.resolve(api?.list())
      .then((list) => {
        if (live && list) setTerminals(list)
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoaded(true)
      })
    return () => {
      live = false
      off?.()
    }
  }, [])

  const open = useCallback(async (request: { projectId: string | null; rootPath: string }) => {
    const result = await window.electronAPI.terminals.open(request)
    if (result.success) {
      setTerminals((list) =>
        list.some((item) => item.id === result.terminal.id) ? list : [...list, result.terminal]
      )
    }
    return result
  }, [])

  return { terminals, loaded, open }
}
