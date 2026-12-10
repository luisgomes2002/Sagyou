import { useState, useEffect, useMemo, useRef } from 'react'
import { v4 as uuidv4 } from 'uuid'
import type { Project } from '@sagyou/core/types'
import { SessionTabs, type SessionItem } from './fleet/SessionTabs'
import { NewSessionPanel, type Harness, type SessionRequest } from './fleet/NewSessionPanel'
import { LiveRunWorkspace } from './fleet/Workspaces'
import { useCodeAgentRuns } from './fleet/useCodeAgentRuns'
import { ServerTerminal } from './fleet/ServerTerminal'
import { ShellTerminal } from './fleet/ShellTerminal'
import { useShellTerminals } from './fleet/useShellTerminals'
import { allHidden, useFleetLayout } from './fleet/fleetLayout'
import { ShowBarsButton } from './fleet/LayoutControls'
import { TiledWorkspace } from './fleet/TiledWorkspace'
import {
  retainFleetSelection,
  retainSplits,
  retainedFleetSelection,
  retainedSplits
} from './fleet/fleetSelection'
import { DropArea } from './fleet/DropArea'
import { ShortcutBar } from './fleet/ShortcutBar'
import { sessionShortcut } from '../../utils/shortcuts'
import {
  MAX_PANES,
  detach,
  dropInto,
  groupTabs,
  leaves,
  pruneAll,
  removePane,
  splitOf,
  type Edge,
  type SplitNode
} from './fleet/tiling'

const FULL_TEXT = `No máximo ${MAX_PANES} painéis.`
import { ConfirmDialog } from '../ConfirmDialog'
import { useRcServers } from '../../hooks/useRcServers'
import { useSeeThrough } from '../../hooks/useTerminalAppearance'
import {
  SERVER_LIVE_STATES,
  SERVER_STATE_TEXT,
  SERVER_STOP_FAILED,
  serverSessionKey
} from '../../utils/rcServers'

// ---------------------------------------------------------------------------
// Code sessions
//
// Session tabs sit above the selected terminal or diff and its context inspector.
// Main owns the agent state; this view only derives what it displays.
// ---------------------------------------------------------------------------

const NEW = 'new'

export function FleetView({
  projects,
  retainThread = false
}: {
  projects: Project[]
  /** App opts in because it owns navigation; isolated mounts start clean. */
  retainThread?: boolean
}): React.JSX.Element {
  const [selected, setSelected] = useState<string | null>(
    retainThread ? retainedFleetSelection() : null
  )
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')
  const [harnesses, setHarnesses] = useState<Harness[]>([])
  const [stoppingServer, setStoppingServer] = useState<string | null>(null)
  const [serverError, setServerError] = useState<{ projectId: string; message: string } | null>(
    null
  )
  const { servers, loaded: serversLoaded, reload: reloadServers } = useRcServers()
  const { terminals, loaded: terminalsLoaded, open: openShell } = useShellTerminals()

  const {
    runs: codeRuns,
    hydrated,
    stopAgent,
    setAuto,
    approveAgent,
    terminalInput,
    terminalResize
  } = useCodeAgentRuns()

  useEffect(() => {
    void window.electronAPI.ai.harnesses
      ?.status()
      .then(setHarnesses)
      .catch(() => {})
  }, [])

  // ── Derived helpers ────────────────────────────────────────────────────────
  const projectNameOf = (dir: string, projectId?: string | null): string => {
    const byId = projectId ? projects.find((p) => p.id === projectId) : undefined
    if (byId) return byId.name
    const byPath = projects.find((p) => p.codePaths?.some((cp) => dir.includes(cp.path)))
    return byPath?.name ?? (projectId === null ? 'Geral' : (dir.split(/[\\/]/).pop() ?? 'Código'))
  }

  const harnessLabelOf = (id?: string, fallback = 'Harness'): string =>
    harnesses.find((h) => h.id === id)?.label ?? fallback

  // ── Session list ───────────────────────────────────────────────────────────
  const items = useMemo<SessionItem[]>(() => {
    const live: SessionItem[] = codeRuns.map((run) => ({
      key: `run:${run.id}`,
      kind: 'run',
      title:
        run.interactive && /^Abra uma sessão interativa/.test(run.task)
          ? 'Sessão interativa'
          : run.task,
      subtitle: `${projectNameOf(run.dir, run.projectId)} · ${harnessLabelOf(run.harness, run.model)}`,
      status: run.approvals.length || run.questions.length ? 'attention' : 'running'
    }))
    // Remote Control servers the Sagyou runs: a tab while their terminal lives.
    const serverTabs: SessionItem[] = servers
      .filter((server) => SERVER_LIVE_STATES.includes(server.state))
      .map((server) => ({
        key: serverSessionKey(server.projectId),
        kind: 'server',
        title: `Servidor: ${server.name}`,
        subtitle: SERVER_STATE_TEXT[server.state],
        status: server.state === 'needs-confirm' ? 'attention' : 'running'
      }))
    const shellTabs: SessionItem[] = terminals.map((terminal) => ({
      key: terminal.id,
      kind: 'shell',
      title: `Terminal ${terminal.number}`,
      subtitle: terminal.folder,
      status: 'running'
    }))
    return [...live, ...shellTabs, ...serverTabs]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeRuns, projects, harnesses, servers, terminals])

  const [arranged, setSplits] = useState<SplitNode[]>(retainThread ? retainedSplits() : [])

  // Resolve what is on screen. A selection whose session ended falls back to a
  // pane that was beside it, else to the first one, but only once main answered: an empty first
  // render is normal while the IPC snapshot is in flight.
  const effective = useMemo(() => {
    if (selected === NEW) return NEW
    if (selected && items.some((item) => item.key === selected)) return selected
    if (selected?.startsWith('run:') && !hydrated) return selected
    if (selected?.startsWith('server:') && !serversLoaded) return selected
    if (selected?.startsWith('shell:') && !terminalsLoaded) return selected
    const former = selected ? splitOf(arranged, selected) : null
    const beside = former && leaves(former).find((key) => items.some((item) => item.key === key))
    if (beside) return beside
    // Only a code session or a terminal is a fallback: a server tab opens by a
    // click or by the selection Configurações leaves, never on its own.
    return items.find((item) => item.kind !== 'server')?.key ?? NEW
  }, [selected, items, arranged, hydrated, serversLoaded, terminalsLoaded])

  useEffect(() => {
    if (retainThread && hydrated && serversLoaded && terminalsLoaded)
      retainFleetSelection(effective === NEW ? null : effective)
  }, [effective, hydrated, serversLoaded, terminalsLoaded, retainThread])

  // ── Layout ─────────────────────────────────────────────────────────────────
  const showingSession = effective !== NEW
  const waiting = items.filter((item) => item.status === 'attention').length
  const tabsHidden = useFleetLayout((state) => showingSession && state.hidden.tabs)

  // ── Side by side ───────────────────────────────────────────────────────────
  // Only what the user types in can be split; a server stays alone on screen.
  const splittable = items.filter((item) => item.kind !== 'server')
  const [dragging, setDragging] = useState<string | null>(null)
  const [closing, setClosing] = useState<string | null>(null)
  // Until main answers, an empty list says nothing about the sessions of a split.
  const listed = hydrated && terminalsLoaded
  const liveKeys = splittable.map((item) => item.key)
  const splits = listed ? pruneAll(arranged, liveKeys) : arranged
  // The split on screen is the one holding the selected session.
  const split = splitOf(splits, effective)
  const tiling = split !== null
  const onSession = splittable.some((item) => item.key === effective)
  const endDrag = (): void => setDragging(null)

  // What is alive now, for a terminal that finishes opening later.
  const liveRef = useRef({ keys: liveKeys, listed })
  useEffect(() => {
    liveRef.current = { keys: liveKeys, listed }
  })

  useEffect(() => {
    if (retainThread && listed) retainSplits(splits)
  }, [retainThread, listed, splits])

  /** What a dragged session splits: the panes on screen, or the one session there. */
  const dropSplit = split ?? (onSession ? { key: effective } : null)

  const dropOn = (target: string, edge: Edge): void => {
    const moved = dragging
    setDragging(null)
    if (!moved || !dropSplit) return
    const result = dropInto(splits, target, moved, edge)
    // A full screen keeps its panes; the dropped session is not shown alone instead.
    if (result.full) return setStartError(FULL_TEXT)
    if (result.splits === splits) return
    setStartError('')
    setSplits(result.splits)
    setSelected(moved)
  }

  /** A pane dragged back to the tabs leaves the split; its session keeps running. */
  const dropBack = (): void => {
    const moved = dragging
    setDragging(null)
    if (!moved || !split || !leaves(split).includes(moved)) return
    const rest = removePane(split, moved)
    setSplits(detach(splits, moved))
    if (rest) setSelected(leaves(rest)[0])
  }

  // `Alt+number` and `Ctrl+Tab` follow the order the tabs are shown in.
  const switching = useRef({ order: [] as string[], current: effective })
  useEffect(() => {
    const order = groupTabs(items, splits)
      .flat()
      .map((item) => item.key)
    switching.current = { order, current: effective }
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const asked = sessionShortcut(event)
      if (!asked) return
      event.preventDefault()
      if (document.querySelector('[aria-modal="true"]')) return
      const { order, current } = switching.current
      const here = order.indexOf(current)
      const key =
        'index' in asked
          ? order[asked.index]
          : order[here < 0 ? 0 : (here + asked.step + order.length) % order.length]
      if (!key) return
      setStartError('')
      setSelected(key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const everythingHidden = useFleetLayout(allHidden)
  useSeeThrough(showingSession)

  useEffect(() => useFleetLayout.getState().load(), [])

  useEffect(() => {
    useFleetLayout.setState({ showingSession, waiting })
  }, [showingSession, waiting])

  useEffect(() => {
    useFleetLayout.setState({ tiling })
  }, [tiling])

  // Leaving the screen gives the app its sidebar back.
  useEffect(() => () => useFleetLayout.setState({ showingSession: false, tiling: false }), [])

  // The session the window listener below acts on, always the one on screen now.
  const closeTarget = useRef<string | null>(null)
  useEffect(() => {
    closeTarget.current = effective
  })

  useEffect(() => {
    // Never Escape: the program in the terminal uses it.
    const onKey = (event: KeyboardEvent): void => {
      if (!event.ctrlKey || !event.shiftKey) return
      if (event.code === 'KeyW') {
        // Only a plain terminal: an agent session ends by its own command (/exit).
        const active = closeTarget.current
        if (!active?.startsWith('shell:')) return
        event.preventDefault()
        setClosing(active)
        return
      }
      if (event.code !== 'KeyF') return
      if (!useFleetLayout.getState().showingSession) return
      event.preventDefault()
      useFleetLayout.getState().toggleAll()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const stopServer = async (projectId: string): Promise<void> => {
    if (stoppingServer) return
    setStoppingServer(projectId)
    setServerError(null)
    try {
      const result = await window.electronAPI.rcServers.stop(projectId)
      if (!result.success) setServerError({ projectId, message: SERVER_STOP_FAILED })
    } catch {
      setServerError({ projectId, message: SERVER_STOP_FAILED })
    } finally {
      setStoppingServer(null)
      void reloadServers()
    }
  }

  // ── Actions ────────────────────────────────────────────────────────────────
  const startSession = async (request: SessionRequest): Promise<void> => {
    if (starting) return
    const project = projects.find((item) => item.id === request.projectId)
    const root = (project?.codePaths ?? []).find((item) => item.path === request.rootPath)
    if (request.projectId && (!project || (request.rootPath && !root))) {
      setStartError('Selecione uma raiz de código autorizada para o projeto.')
      return
    }
    setStartError('')
    setStarting(true)
    try {
      if (request.harnessId) {
        // Main picks the executable from the persisted selection, so the choice
        // made here has to be the persisted one.
        const config = await window.electronAPI.ai.config.get()
        await window.electronAPI.ai.config.set({ ...config, codeHarness: request.harnessId })
      }
      const result = await window.electronAPI.ai.codeAgent.run({
        path: root?.path ?? '',
        projectId: request.projectId,
        sessionId: uuidv4()
      })
      if (!result.success || !result.runId || !result.dir) {
        setStartError(result.error ?? 'Não foi possível iniciar o terminal.')
        return
      }
      setSelected(`run:${result.runId}`)
    } catch (reason) {
      setStartError(
        reason instanceof Error ? reason.message : 'Não foi possível iniciar o terminal.'
      )
    } finally {
      setStarting(false)
    }
  }

  /** `Ctrl+Shift+Enter`: one more terminal, to the right of the active pane. */
  const addPane = async (): Promise<void> => {
    if (!split) return
    if (leaves(split).length >= MAX_PANES) return setStartError(FULL_TEXT)
    const target = effective
    const result = await openShell({ projectId: null, rootPath: '' }).catch(() => null)
    if (!result?.success) {
      setStartError(result?.error ?? 'Não foi possível abrir o terminal.')
      return
    }
    setStartError('')
    const added = result.terminal.id
    // The screen may have changed while the terminal opened: join the target where it is now.
    setSplits((current) => {
      const { keys, listed } = liveRef.current
      const alive = listed ? pruneAll(current, [...keys, added]) : current
      if (listed && !keys.includes(target)) return alive
      return dropInto(alive, target, added, 'right').splits
    })
    setSelected(added)
  }

  const openTerminal = async (request: {
    projectId: string | null
    rootPath: string
  }): Promise<void> => {
    if (starting) return
    setStartError('')
    setStarting(true)
    try {
      const result = await openShell(request)
      if (result.success) setSelected(result.terminal.id)
      else setStartError(result.error)
    } catch {
      setStartError('Não foi possível abrir o terminal.')
    } finally {
      setStarting(false)
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  const renderMain = (): React.JSX.Element => {
    if (effective === NEW) {
      return (
        <div className="h-full overflow-y-auto">
          {items.length === 0 && !starting && (
            <p className="px-6 pt-6 text-center text-sm text-[#8a8a92]">Nenhum agente ativo</p>
          )}
          <NewSessionPanel
            projects={projects}
            harnesses={harnesses}
            starting={starting}
            error={startError}
            onStart={(request) => void startSession(request)}
            onOpenTerminal={(request) => void openTerminal(request)}
            onCancel={items.length ? () => setSelected(items[0].key) : undefined}
          />
        </div>
      )
    }
    const [kind, ...rest] = effective.split(':')
    const id = rest.join(':')
    if (kind === 'shell') {
      const terminal = terminals.find((item) => item.id === effective)
      if (!terminal) return <p className="p-6 text-sm text-[#8a8a92]">Conectando ao terminal…</p>
      return <ShellTerminal key={terminal.id} terminal={terminal} />
    }
    if (kind === 'run') {
      const run = codeRuns.find((item) => item.id === id)
      if (!run) return <p className="p-6 text-sm text-[#8a8a92]">Conectando à sessão…</p>
      return (
        <LiveRunWorkspace
          run={run}
          harness={harnesses.find((h) => h.id === run.harness)}
          projectName={projectNameOf(run.dir, run.projectId)}
          onApprove={approveAgent}
          onStop={stopAgent}
          onSetAuto={setAuto}
          onTerminalInput={terminalInput}
          onTerminalResize={terminalResize}
        />
      )
    }
    if (kind === 'server') {
      const server = servers.find((item) => item.projectId === id)
      if (!server) return <p className="p-6 text-sm text-[#999999]">Conectando ao servidor…</p>
      return (
        <ServerTerminal
          server={server}
          stopping={stoppingServer === id}
          error={serverError?.projectId === id ? serverError.message : null}
          onStop={(projectId) => void stopServer(projectId)}
        />
      )
    }
    return <p className="p-6 text-sm text-[#8a8a92]">Sessão encerrada.</p>
  }

  return (
    <div className="see-through relative flex h-full min-h-0 flex-1 flex-col">
      {!tabsHidden && (
        <SessionTabs
          items={items}
          splits={splits}
          selectedKey={effective === NEW ? null : effective}
          onSelect={(key) => {
            // A warning belongs to the screen it happened on.
            setStartError('')
            setSelected(key)
          }}
          onNew={() => {
            setStartError('')
            setSelected(NEW)
          }}
          starting={starting}
          onClose={setClosing}
          onDragStart={setDragging}
          onDragEnd={endDrag}
          onDropBack={dropBack}
        />
      )}
      {/* Without a bar to hold it, the button floats, clear of "Copiar". */}
      {tabsHidden && <ShowBarsButton className="absolute right-24 top-1 z-20" />}
      <main className="see-through relative min-h-0 min-w-0 flex-1 bg-[#0b0b0f]">
        {tiling && split ? (
          <TiledWorkspace
            sessions={splittable}
            split={split}
            activeKey={effective}
            onActivate={setSelected}
            onDragStart={setDragging}
            onDragEnd={endDrag}
            runs={codeRuns}
            terminals={terminals}
            harnesses={harnesses}
            projectNameOf={(run) => projectNameOf(run.dir, run.projectId)}
            onApprove={approveAgent}
            onTerminalInput={terminalInput}
            onTerminalResize={terminalResize}
            onNewTerminal={() => void addPane()}
            error={startError}
          />
        ) : (
          renderMain()
        )}
        {dragging && dropSplit && <DropArea split={dropSplit} onDrop={dropOn} />}
      </main>
      {showingSession && !everythingHidden && (
        <ShortcutBar
          split={tiling}
          canSplit={splittable.length > 1}
          canSwitch={items.length > 1}
          shell={effective.startsWith('shell:')}
        />
      )}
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
