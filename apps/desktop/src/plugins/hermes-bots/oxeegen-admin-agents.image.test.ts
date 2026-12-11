import { describe, expect, test, vi } from 'vitest'

import { $botMeta } from './data'
import { ensureAdminAgents } from './oxeegen-admin-agents'

const IMAGE = 'data:image/jpeg;base64,/9j/4AAQ'

const { hostMock, setPortalAgentAvatarMock } = vi.hoisted(() => ({
  hostMock: {
    connections: vi.fn(),
    request: vi.fn(),
    requestProfile: vi.fn(),
    state: { connectionId: { get: () => 'local' }, profile: { get: () => 'default' } }
  },
  setPortalAgentAvatarMock: vi.fn()
}))

vi.mock('@hermes/plugin-sdk', async () => {
  const { atom } = await import('nanostores')

  return {
    atom,
    host: hostMock,
    parseOrbShape: () => null,
    queryClient: { invalidateQueries: vi.fn() },
    setPortalAgentAvatar: setPortalAgentAvatarMock,
    setProfileColor: vi.fn(),
    useQuery: vi.fn(),
    useValue: vi.fn()
  }
})

vi.mock('./shared', () => ({ getPluginCtx: () => ({ storage: { get: vi.fn(), set: vi.fn() } }), ID: 'hermes-bots' }))

describe("the administrator's image on the gateway's bot", () => {
  test('shows at once, though the roster read the former avatar before it was written', async () => {
    // The roster's first paint cached the gateway's former avatar.
    $botMeta.set({ 'elminster::default': { image: 'data:image/png;base64,former' } })
    hostMock.connections.mockResolvedValue([
      { id: 'elminster', adminAgent: { description: 'Mage', image: IMAGE, name: 'Elminster', revision: 'r1' } }
    ])
    hostMock.requestProfile.mockImplementation(async (_route: unknown, method: string) =>
      method === 'profiles.list' ? { profiles: [{ name: 'default' }] } : {}
    )

    await ensureAdminAgents()

    expect($botMeta.get()['elminster::default'].image).toBe(IMAGE)
    expect(setPortalAgentAvatarMock).toHaveBeenCalledWith('default', { image: IMAGE }, 'elminster')
  })
})
