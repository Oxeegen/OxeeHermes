import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, expect, it } from 'vitest'

import { createCrashRecoveryTracker, type RunStateStore } from './crash-recovery-notice'
import { closedByInstaller } from './oxeegen-closed-by-installer'

const STARTED = 1_800_000_000_000
let dir: string
let machineFile: string

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'oxee-closed-'))
  machineFile = path.join(dir, 'oxeegen.env')
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

function configuredAt(ms: number) {
  writeFileSync(machineFile, 'OXEEGEN_REGION=eu\n')
  utimesSync(machineFile, ms / 1000, ms / 1000)
}

/** Version `from` is killed, then version `to` starts: what does the user get told? */
function noticesAfterKill(from: string, to: string) {
  let text: string | null = null

  const store: RunStateStore = {
    read: () => text,
    write: value => {
      text = value
    }
  }

  const tracker = (version: string) =>
    createCrashRecoveryTracker({
      store,
      version,
      now: () => STARTED,
      expectedStop: previous => closedByInstaller(previous, version, machineFile)
    })

  tracker(from).beginRun()
  const next = tracker(to)
  next.beginRun()

  return next.take()
}

it('stays quiet after an update closed the app', () => {
  expect(noticesAfterKill('1.0.7', '1.1.0')).toEqual([])
})

it('stays quiet after the same version was redeployed with new settings', () => {
  configuredAt(STARTED + 60_000)
  expect(noticesAfterKill('1.0.7', '1.0.7')).toEqual([])
})

it('still reports a crash, with or without an older machine configuration', () => {
  expect(noticesAfterKill('1.0.7', '1.0.7')).toHaveLength(1)
  configuredAt(STARTED - 60_000)
  expect(noticesAfterKill('1.0.7', '1.0.7')).toHaveLength(1)
})
