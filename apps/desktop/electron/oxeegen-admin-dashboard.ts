/**
 * Oxeegen: the Hermes dashboard (`hermes dashboard`) on every address of this computer, for an
 * administrator to sign in from the local network (VDI support and management).
 *
 * The machine file's OXEEGEN_ADMIN_PASSWORD_HASH (oxeegen-managed.ts parseMachineAdminAccess) turns
 * it on; the composed managed config already carries its dashboard.basic_auth sign-in, without which
 * Hermes refuses a non-loopback bind. The dashboard is its own server, beside the gateway this app
 * attaches to: it starts once the app's local backend is up (so the runtime is installed) and stops
 * when the app quits. A busy port or a crash is logged, not retried: the app keeps working without it.
 */

import fs from 'node:fs'

import { parseMachineAdminAccess } from './oxeegen-managed'

export interface ResolvedCommand {
  args: string[]
  command: null | string
  env: NodeJS.ProcessEnv
  shell?: boolean
}

export interface DashboardChild {
  kill: (signal: NodeJS.Signals) => void
  killed?: boolean
  on: (event: 'error' | 'exit', listener: (value: unknown) => void) => unknown
  pid?: number
  stderr?: NodeJS.ReadableStream | null
  stdout?: NodeJS.ReadableStream | null
}

export interface AdminDashboardDeps {
  log: (line: string) => void
  machineFile: string
  /** The environment the app's gateway starts from (HERMES_HOME, HERMES_MANAGED_DIR, the user's
   *  folders): a resolved command's env holds only the overrides laid over it. */
  parentEnv: () => NodeJS.ProcessEnv
  readFile?: (file: string) => null | string
  /** The `hermes <args>` command line, as the app runs its own backend. */
  resolve: (args: string[]) => Promise<ResolvedCommand>
  spawn: (command: string, args: string[], options: object) => DashboardChild
  stop: (child: DashboardChild) => void
}

export function adminDashboardArgs(port: number): string[] {
  return ['dashboard', '--host', '0.0.0.0', '--port', String(port), '--no-open', '--skip-build']
}

function readText(file: string): null | string {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function forwardLines(stream: NodeJS.ReadableStream | null | undefined, log: (line: string) => void): void {
  stream?.on('data', (chunk: Buffer | string) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line.trim()) {
        log(`[admin-dashboard] ${line}`)
      }
    }
  })
}

export function createAdminDashboard(deps: AdminDashboardDeps) {
  const read = deps.readFile ?? readText
  let started = false
  let child: DashboardChild | null = null

  async function start(): Promise<void> {
    if (started) {
      return
    }

    started = true
    const text = read(deps.machineFile)
    const access = text === null ? null : parseMachineAdminAccess(text)

    // An invalid entry was already logged when the managed scope was composed.
    if (!access || 'error' in access) {
      return
    }

    const backend = await deps.resolve(adminDashboardArgs(access.port))

    if (!backend.command) {
      deps.log('[admin-dashboard] no Hermes runtime to run the dashboard')

      return
    }

    deps.log(`[admin-dashboard] starting on 0.0.0.0:${access.port} for "${access.username}"`)
    const spawned = deps.spawn(backend.command, backend.args, {
      env: { ...deps.parentEnv(), ...backend.env },
      shell: Boolean(backend.shell),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })

    child = spawned
    forwardLines(spawned.stdout, deps.log)
    forwardLines(spawned.stderr, deps.log)
    spawned.on('error', error => deps.log(`[admin-dashboard] could not start: ${String(error)}`))
    spawned.on('exit', code => {
      deps.log(`[admin-dashboard] exited (${String(code)})`)

      if (child === spawned) {
        child = null
      }
    })
  }

  return {
    /** Called with each local backend that comes up; the first one starts the dashboard. */
    backendReady(connection: { mode?: string } | null | undefined): void {
      if (connection && connection.mode !== 'remote') {
        start().catch(error => deps.log(`[admin-dashboard] could not start: ${String(error)}`))
      }
    },
    stop(): void {
      if (child) {
        deps.stop(child)
        child = null
      }
    }
  }
}
