import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { en } from '@/i18n/en'
import { createClientSessionState } from '@/lib/chat-runtime'
import { $activeGatewayProfile } from '@/store/profile'
import { $connection, $sessions } from '@/store/session'
import { $sessionStates } from '@/store/session-states'

import { storedJournal } from './prepared-submissions-test-utils'
import { useSubmitPrompt } from './submit'
import type { GatewayRequest } from './utils'

vi.mock('@/store/gateway', async original => ({
  ...(await original<Record<string, unknown>>()),
  retainGatewayForSessionTurn: vi.fn(async () => () => undefined)
}))

beforeEach(() => {
  window.localStorage.clear()
  $sessions.set([])
  $sessionStates.set({})
  $connection.set(null)
  $activeGatewayProfile.set('default')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

type ClientSessionState = ReturnType<typeof createClientSessionState>

function submitWith(receipt: Record<string, unknown>) {
  let state: ClientSessionState = createClientSessionState()
  const requestGateway = vi.fn(async (_method: string) => receipt as never)

  const deps = {
    activeSessionIdRef: { current: 'runtime-a' as string | null },
    selectedStoredSessionIdRef: { current: 'stored-a' as string | null },
    busyRef: { current: false },
    copy: en.desktop,
    createBackendSessionForSend: vi.fn(async () => null),
    getRoutedStoredSessionId: () => null,
    getRuntimeIdForStoredSession: () => 'runtime-a',
    getRouteToken: () => 'same-route',
    requestGateway: requestGateway as GatewayRequest,
    runtimeIdByStoredSessionIdRef: { current: new Map([['stored-a', 'runtime-a']]) },
    resumeStoredSession: vi.fn(),
    syncAttachmentsForSubmit: vi.fn(async (sessionId: string) => ({ sessionId, attachments: [] })),
    updateSessionState: vi.fn((_sid: string, updater: (s: ClientSessionState) => ClientSessionState) => {
      state = updater(state)

      return state
    })
  }

  return { deps, requestGateway, state: () => state }
}

// A remote Hermes Agent v0.21 gateway ignores `submission_id` and answers an accepted prompt with
// `{status: 'streaming'}` alone. Refusing that receipt gave the words back to the composer while the
// turn ran on the remote anyway: the text came back after every Enter in a remote bot's chat.
it("an older gateway's {status: 'streaming'} receipt is an accepted send", async () => {
  const { deps, requestGateway, state } = submitWith({ status: 'streaming' })
  const { result } = renderHook(() => useSubmitPrompt(deps as never))

  await act(async () => {
    expect(await result.current('ok merci', { submission_id: 'legacy-1' })).toBe(true)
  })

  expect(requestGateway.mock.calls.filter(([method]) => method === 'prompt.submit')).toHaveLength(1)
  expect(state().messages.filter(message => message.role === 'user').map(message => message.id)).toEqual(['user-legacy-1'])
  expect(storedJournal()).toEqual({})
})

it('a streaming receipt naming another submission is still not this send', async () => {
  const { deps, state } = submitWith({ status: 'streaming', submission_id: 'someone-else' })
  const { result } = renderHook(() => useSubmitPrompt(deps as never))

  await act(async () => {
    expect(await result.current('ok merci', { submission_id: 'legacy-2' })).toBe(false)
  })

  expect(state().messages.filter(message => message.role === 'user')).toHaveLength(0)
})
