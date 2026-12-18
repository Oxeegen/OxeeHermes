import { translateNow } from '@/i18n'
import { notify } from '@/store/notifications'

type CrashRecoveryNotice = Awaited<
  ReturnType<NonNullable<NonNullable<Window['hermesDesktop']>['takeCrashRecoveryNotices']>>
>[number]

function showNotice(notice: CrashRecoveryNotice) {
  const desktop = window.hermesDesktop
  const renderer = notice.kind === 'renderer-recovered'

  const message = renderer
    ? [
        translateNow('boot.crashNotice.rendererMessage', notice.reason),
        notice.reason === 'killed' ? translateNow('boot.crashNotice.killedHint') : null
      ]
        .filter(Boolean)
        .join(' ')
    : translateNow('boot.crashNotice.uncleanMessage')

  notify({
    id: `crash-recovery-${notice.kind}`,
    kind: 'warning',
    title: translateNow(renderer ? 'boot.crashNotice.rendererTitle' : 'boot.crashNotice.uncleanTitle'),
    message,
    detail: translateNow('boot.crashNotice.nextSteps'),
    // Restoring the last chat clears transient notifications during startup.
    persistent: true,
    durationMs: 0,
    action: {
      label: translateNow('boot.crashNotice.openLogs'),
      onClick: () => void desktop?.revealLogs?.().catch(() => undefined)
    }
    // Oxee Hermes: no "Get help" button, it opened upstream's issue tracker.
  })
}

/** Ask the main process once per renderer load what Hermes recovered from, and say so. */
export async function showCrashRecoveryNotices(): Promise<void> {
  const take = window.hermesDesktop?.takeCrashRecoveryNotices

  if (typeof take !== 'function') {
    return
  }

  try {
    for (const notice of await take()) {
      showNotice(notice)
    }
  } catch {
    // A missing handler (older main process) only costs the notice.
  }
}
