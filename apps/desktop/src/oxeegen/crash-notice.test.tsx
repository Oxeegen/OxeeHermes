import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { showCrashRecoveryNotices } from '@/store/crash-recovery-notice'
import { $notifications, clearNotifications } from '@/store/notifications'

const original = window.hermesDesktop

beforeEach(() => {
  clearNotifications()
  window.hermesDesktop = {
    takeCrashRecoveryNotices: vi.fn(async () => [{ kind: 'renderer-recovered', reason: 'crashed', at: 1 }])
  } as unknown as Window['hermesDesktop']
})

afterEach(() => {
  clearNotifications()
  window.hermesDesktop = original
})

it('offers the logs after a crash, not the upstream issue tracker', async () => {
  await showCrashRecoveryNotices()

  const [notice] = $notifications.get()
  expect(notice.action).toBeDefined()
  expect(notice.secondaryAction).toBeUndefined()
})
