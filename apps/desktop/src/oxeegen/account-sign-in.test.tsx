import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DesktopOnboardingOverlay } from '@/components/onboarding'
import {
  $desktopOnboarding,
  closeManualOnboarding,
  type DesktopOnboardingState,
  type OnboardingContext,
  startManualProviderOAuth
} from '@/store/onboarding'
import { markOnboardingDecided } from '@/store/onboarding-presence'
import type { OAuthProvider } from '@/types/hermes'

import { oxeegenAccountProviders } from './settings-policy'

const account = (id: string, name: string, logged_in = false): OAuthProvider => ({
  cli_command: `hermes auth add ${id}`,
  docs_url: 'https://example.invalid/docs',
  flow: 'device_code',
  id,
  name,
  status: { logged_in } as OAuthProvider['status']
})

const hermesApi = vi.hoisted(() => ({
  cancelOAuthSession: vi.fn(async () => ({ ok: true })),
  listOAuthProviders: vi.fn(),
  pollOAuthSession: vi.fn(() => new Promise(() => {})),
  startOAuthLogin: vi.fn(async (_providerId: string, _scope?: unknown) => ({
    expires_in: 600,
    flow: 'device_code' as const,
    poll_interval: 0,
    session_id: 's-1',
    user_code: 'WXYZ-1234',
    verification_url: 'https://example.invalid/device'
  }))
}))

vi.mock('@/hermes', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  cancelOAuthSession: hermesApi.cancelOAuthSession,
  listOAuthProviders: hermesApi.listOAuthProviders,
  pollOAuthSession: hermesApi.pollOAuthSession,
  startOAuthLogin: hermesApi.startOAuthLogin
}))

const originalDesktop = window.hermesDesktop

beforeEach(() => {
  markOnboardingDecided()
  hermesApi.listOAuthProviders.mockResolvedValue({ providers: [account('openai-codex', 'ChatGPT')] })
  window.hermesDesktop = { ...originalDesktop, openExternal: vi.fn(async () => undefined) } as typeof window.hermesDesktop
  $desktopOnboarding.set({
    configured: true,
    flow: { status: 'idle' },
    mode: 'oauth',
    providers: null,
    reason: null,
    requested: false,
    firstRunSkipped: false,
    manual: false,
    localEndpoint: false,
    freeTierReady: false
  } satisfies DesktopOnboardingState)
})

afterEach(() => {
  closeManualOnboarding()
  cleanup()
  window.hermesDesktop = originalDesktop
  vi.clearAllMocks()
})

describe('an account sign-in from Settings → Providers', () => {
  it('drives that account in the overlay, never the Oxeegen key form, and Cancel closes it', async () => {
    render(
      <DesktopOnboardingOverlay
        enabled
        profile="default"
        requestGateway={(() => new Promise(() => {})) as OnboardingContext['requestGateway']}
      />
    )

    startManualProviderOAuth('openai-codex')

    await waitFor(() => expect(screen.getByText(/^Sign in with ChatGPT/)).toBeTruthy())
    expect(hermesApi.startOAuthLogin.mock.calls[0]?.[0]).toBe('openai-codex')
    expect(screen.getByText('W')).toBeTruthy()
    expect(screen.queryByText('Connect to Oxeegen')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect($desktopOnboarding.get().manual).toBe(false))
    expect(screen.queryByText('Connect to Oxeegen')).toBeNull()
  })
})

describe('the Accounts list', () => {
  it('offers no Nous Portal account, but keeps one already signed in so it can be disconnected', () => {
    const ids = (providers: OAuthProvider[]) => oxeegenAccountProviders(providers).map(p => p.id)

    expect(ids([account('nous', 'Nous Portal'), account('openai-codex', 'ChatGPT')])).toEqual(['openai-codex'])
    expect(ids([account('nous', 'Nous Portal', true)])).toEqual(['nous'])
    expect(ids([{ ...account('nous', 'Nous Portal', true), status: { free_tier: true, logged_in: true } as OAuthProvider['status'] }])).toEqual([])
  })
})
