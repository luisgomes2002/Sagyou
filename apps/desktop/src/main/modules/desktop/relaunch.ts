// Restarting to apply a window option (spec docs/specs/2026-12-09-terminal-fleet.md),
// in the same order as an update install: nothing is closed before it is saved.
export interface RelaunchDeps {
  stopAgentTimers: () => Promise<unknown>
  flush: () => Promise<boolean>
  allowClose: () => void
  relaunch: (options: { args: string[]; execPath?: string }) => void
  quit: () => void
  /** The save failed: give the screen and the X back. */
  abort: () => void
  argv: string[]
  /** An AppImage mounts a new folder each run, so it has to relaunch its own file. */
  appImage: string | undefined
}

export type RelaunchResult = { success: true } | { success: false; error: string }

export function createRelaunch(deps: RelaunchDeps): () => Promise<RelaunchResult> {
  // A second click while one is under way gets the same answer, never a second restart.
  let running: Promise<RelaunchResult> | null = null
  return () => {
    running ??= run().finally(() => {
      running = null
    })
    return running
  }

  async function run(): Promise<RelaunchResult> {
    await deps.stopAgentTimers()
    if (!(await deps.flush())) {
      deps.abort()
      return { success: false, error: 'Não foi possível salvar. O Sagyou não foi reiniciado.' }
    }
    deps.allowClose()
    // Without --hidden: the user asked to restart, so the window comes back.
    const args = deps.argv.slice(1).filter((arg) => arg !== '--hidden')
    deps.relaunch({ args, ...(deps.appImage ? { execPath: deps.appImage } : {}) })
    deps.quit()
    return { success: true }
  }
}
