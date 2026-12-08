import { describe, expect, test } from 'vitest'

import { adminAgentPlans, applyAdminAgent } from './oxeegen-admin-agents'
import type { RosterRow } from './types'

const IMAGE = 'data:image/png;base64,iVBORw0KGgo='

/** A remote gateway's profiles, answering the RPCs the plugin sends it. */
function gateway(profiles: RosterRow[] = []) {
  const calls: Array<[string, Record<string, unknown>]> = []

  const request = async <T>(_connectionId: string, method: string, params: Record<string, unknown>): Promise<T> => {
    calls.push([method, params])

    if (method === 'profiles.list') {
      return { profiles } as T
    }

    if (method === 'profiles.create') {
      profiles.push({ name: String(params.name), description: String(params.description) })
    }

    if (method === 'profiles.configure' && params.ui_meta) {
      const profile = profiles.find(p => p.name === params.name)!
      profile.ui_meta = { ...profile.ui_meta, ...(params.ui_meta as RosterRow['ui_meta']) }
    }

    return {} as T
  }

  return { calls, methods: () => calls.map(([method]) => method), profiles, request }
}

describe('the bots of the administrator gateways', () => {
  test('a gateway without the bot gets it: profile, description, avatar and the name as its title', async () => {
    const gw = gateway([{ name: 'default' }])

    const [plan] = adminAgentPlans([
      {
        id: 'support-client',
        adminAgent: { description: 'Répond au support', image: IMAGE, name: 'Support Client', revision: 'r1' }
      },
      { id: 'mine' }
    ])

    expect(plan).toMatchObject({ connectionId: 'support-client', slug: 'support-client' })
    await applyAdminAgent(plan, gw.request)

    expect(gw.methods()).toEqual(['profiles.list', 'profiles.create', 'profiles.set_asset', 'profiles.configure'])
    expect(gw.calls[1][1]).toMatchObject({
      name: 'support-client',
      description: 'Répond au support',
      clone_from: 'default'
    })
    expect(gw.calls[2][1]).toEqual({ name: 'support-client', asset: 'avatar', data: IMAGE })
    expect(gw.profiles[1].ui_meta?.['hermes-bots']).toMatchObject({
      title: 'Support Client',
      imageKind: 'photo',
      oxeegenRevision: 'r1'
    })

    // Every later start (or another user of the gateway): nothing to write.
    await applyAdminAgent(plan, gw.request)
    expect(gw.methods().slice(4)).toEqual(['profiles.list'])
  })

  test('a new revision updates the existing bot and keeps the user settings of its ui_meta', async () => {
    const gw = gateway([
      {
        name: 'support-client',
        description: 'old',
        ui_meta: { 'hermes-bots': { pinned: true, sectionId: 's1', oxeegenRevision: 'r1' } as never }
      }
    ])

    const [plan] = adminAgentPlans([
      { id: 'support-client', adminAgent: { description: 'new', image: null, name: 'Support Client', revision: 'r2' } }
    ])

    await applyAdminAgent(plan, gw.request)

    expect(gw.methods()).toEqual(['profiles.list', 'profiles.configure', 'profiles.configure'])
    expect(gw.calls[1][1]).toEqual({ name: 'support-client', description: 'new' })
    expect(gw.profiles[0].ui_meta?.['hermes-bots']).toMatchObject({
      pinned: true,
      sectionId: 's1',
      title: 'Support Client',
      imageKind: 'shape',
      oxeegenRevision: 'r2'
    })
  })
})
