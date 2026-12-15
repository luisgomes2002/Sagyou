// Restart on Linux without Electron's own launcher.
//
// app.relaunch() starts the new process through Chromium's launcher, which sets
// no_new_privs (NoNewPrivs=1 in /proc/<pid>/status). A process in that state cannot
// use setuid programs: pkexec answers "must be setuid root" and exits 127, so the
// next .deb update failed (and sudo failed in the Sagyou terminals). electron-updater
// restarts the app after installing through the same app.relaunch(), so the swap is
// on the Electron `app` itself. Node's child_process.spawn does not set the flag
// (measured in a Linux container: relaunch() -> 1, spawn -> 0).
import type { SpawnOptions } from 'child_process'

export interface RelaunchOptions {
  args?: string[]
  execPath?: string
}

interface AppLike {
  relaunch: (options?: RelaunchOptions) => void
}

interface Waiter {
  unref: () => void
  kill: () => unknown
}

export interface LinuxRelaunchDeps {
  platform: NodeJS.Platform
  /** The running executable; what relaunch() starts when no execPath is given. */
  execPath: string
  /** process.argv: the default arguments of the new process are argv.slice(1). */
  argv: string[]
  /** This process: the one the new app waits for. */
  pid: number
  spawn: (command: string, args: string[], options: SpawnOptions) => Waiter
}

// The new app must not start while this one lives: it holds the single-instance lock,
// and a second launch that finds it hands over and quits (the user would end with no
// app). So a detached sh waits for this pid to be gone, then becomes the app. It gives
// up after ~2 minutes, in case this process never exits. app.exit(), app.quit() and a
// crash all end the wait the same way, which an 'exit' hook does not (app.exit() skips it).
const WAIT_THEN_EXEC =
  'i=0; while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ "$i" -ge 600 ] && exit 0; sleep 0.2; done; shift; exec "$@"'

export function installLinuxRelaunch(app: AppLike, deps: LinuxRelaunchDeps): void {
  if (deps.platform !== 'linux') return
  let waiter: Waiter | null = null

  app.relaunch = (options?: RelaunchOptions): void => {
    // Like Electron: the last call wins, and there is a single restart.
    try {
      waiter?.kill()
    } catch {
      // Already gone.
    }
    waiter = null
    const execPath = options?.execPath ?? deps.execPath
    const args = options?.args ?? deps.argv.slice(1)
    try {
      waiter = deps.spawn(
        '/bin/sh',
        ['-c', WAIT_THEN_EXEC, 'sagyou-relaunch', String(deps.pid), execPath, ...args],
        { detached: true, stdio: 'ignore' }
      )
      waiter.unref()
    } catch {
      // A restart that cannot start must not break the update or the quit around it.
    }
  }
}
