// Oxeegen: the administration dashboard the app runs beside its gateway (oxeegen-admin-dashboard.ts).

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'

import { describe, test } from 'vitest'

import { createAdminDashboard, type DashboardChild } from './oxeegen-admin-dashboard'

const HASH = 'scrypt$16384$8$1$c2FsdHNhbHRzYWx0c2FsdA==$ZGVyaXZlZGRlcml2ZWRkZXJpdmVkZGVyaXZlZDA='

function harness(machineText: null | string) {
  const spawned: { args: string[]; command: string; options: any }[] = []
  const stopped: DashboardChild[] = []
  const logs: string[] = []
  const child = Object.assign(new EventEmitter(), { kill: () => undefined, pid: 42, stderr: new EventEmitter(), stdout: new EventEmitter() })

  const dashboard = createAdminDashboard({
    log: line => logs.push(line),
    machineFile: 'oxeegen.env',
    parentEnv: () => ({ HERMES_HOME: 'home', HERMES_MANAGED_DIR: 'managed', PATH: 'parent-path', USERPROFILE: 'user' }),
    readFile: () => machineText,
    resolve: async args => ({ args: ['-m', 'hermes_cli.main', ...args], command: 'python', env: { PATH: 'backend-path', PYTHONUTF8: '1' } }),
    spawn: (command, args, options) => {
      spawned.push({ args, command, options })

      return child as unknown as DashboardChild
    },
    stop: target => stopped.push(target)
  })

  return { child, dashboard, logs, spawned, stopped }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

describe('administration dashboard', () => {
  test('with an administration password, the first local backend starts the dashboard on every address on 9119', async () => {
    const { dashboard, spawned } = harness(`OXEEGEN_ADMIN_PASSWORD_HASH=${HASH}\n`)

    dashboard.backendReady({ mode: 'local' })
    dashboard.backendReady({ mode: 'local' })
    await settle()

    assert.equal(spawned.length, 1)
    assert.deepEqual(spawned[0].args, ['-m', 'hermes_cli.main', 'dashboard', '--host', '0.0.0.0', '--port', '9119', '--no-open', '--skip-build'])
    // The managed scope (sign-in included) and the user's home reach it, with the backend's overrides on top.
    assert.deepEqual(spawned[0].options.env, { HERMES_HOME: 'home', HERMES_MANAGED_DIR: 'managed', PATH: 'backend-path', PYTHONUTF8: '1', USERPROFILE: 'user' })
    assert.equal(spawned[0].options.windowsHide, true)
  })

  test('nothing starts without a password, with an invalid one, or for a remote backend', async () => {
    for (const text of [null, 'OXEEGEN_REGION=eu\n', 'OXEEGEN_ADMIN_PASSWORD_HASH=secret\n']) {
      const { dashboard, spawned } = harness(text)
      dashboard.backendReady({ mode: 'local' })
      await settle()
      assert.equal(spawned.length, 0, String(text))
    }

    const { dashboard, spawned } = harness(`OXEEGEN_ADMIN_PASSWORD_HASH=${HASH}\n`)
    dashboard.backendReady({ mode: 'remote' })
    await settle()
    assert.equal(spawned.length, 0)
  })

  test('quitting the app stops the dashboard; its output and exit go to the log', async () => {
    const { child, dashboard, logs, stopped } = harness(`OXEEGEN_ADMIN_PASSWORD_HASH=${HASH}\n`)

    dashboard.backendReady({ mode: 'local' })
    await settle()
    child.stdout.emit('data', 'HERMES_DASHBOARD_READY port=9119\n')
    dashboard.stop()

    assert.equal(stopped.length, 1)
    assert.ok(logs.includes('[admin-dashboard] HERMES_DASHBOARD_READY port=9119'))

    child.emit('exit', 0)
    assert.ok(logs.includes('[admin-dashboard] exited (0)'))
  })
})
