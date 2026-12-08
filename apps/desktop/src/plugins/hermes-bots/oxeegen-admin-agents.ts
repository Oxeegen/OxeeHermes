/**
 * Oxee Hermes: the bots an administrator deploys with the .msi.
 *
 * Each remote gateway the machine file sets (electron/oxeegen-gateways.ts) carries an agent: a name
 * (the gateway's too), an optional description and an optional image. This makes sure the gateway
 * serves a profile of that name, created like the New Bot dialog creates a remote bot, with the
 * description in the profile and the image as its avatar. The revision the administrator's values
 * were applied at is kept in the profile's ui_meta, so the gateway is written once per change, not
 * at every start, and every Desktop pointing at the same gateway agrees on it.
 *
 * A gateway that cannot be reached yet (a user who has not signed in) is tried again at the next
 * roster prime. Users cannot delete the bot: it would come back at the next start.
 */

import { host, queryClient } from '@hermes/plugin-sdk'

import { ROSTER_KEY } from './data'
import { slugifyProfileName } from './labels'
import { composeSoul } from './soul'
import type { BotMeta, RosterRow } from './types'

export interface AdminAgent {
  description: string
  image: null | string
  name: string
  revision: string
}

interface AdminConnectionRow {
  adminAgent?: AdminAgent
  id: string
}

interface AgentPlan {
  connectionId: string
  agent: AdminAgent
  slug: string
}

const applied = new Set<string>()
const inFlight = new Map<string, Promise<void>>()
const protectedBots = new Set<string>()

const botKey = (connectionId: string, slug: string) => `${connectionId}::${slug}`

/** Whether this roster row is a bot an administrator deployed, which the user cannot delete. */
export function isAdminAgentBot(bot: Pick<RosterRow, 'connectionId' | 'name' | 'route'>): boolean {
  const connectionId = bot.route?.connectionId || bot.connectionId || ''

  return Boolean(connectionId) && protectedBots.has(botKey(connectionId, bot.route?.profile || bot.name))
}

export function adminAgentPlans(rows: AdminConnectionRow[]): AgentPlan[] {
  return rows.flatMap(row => {
    const agent = row.adminAgent
    const slug = agent ? slugifyProfileName(agent.name) : ''

    return agent && slug ? [{ agent, connectionId: row.id, slug }] : []
  })
}

type Request = <T>(connectionId: string, method: string, params: Record<string, unknown>) => Promise<T>

const requestOn: Request = (connectionId, method, params) =>
  host.requestProfile({ connectionId, mode: 'remote', profile: 'default', targetProfile: 'default' }, method, params)

/** Brings the gateway's bot in line with the administrator's agent. */
export async function applyAdminAgent(plan: AgentPlan, request: Request = requestOn): Promise<void> {
  const { agent, connectionId, slug } = plan
  const listed = await request<{ profiles?: RosterRow[] }>(connectionId, 'profiles.list', {})
  const existing = (listed?.profiles || []).find(profile => profile.name === slug)
  const meta: BotMeta & { oxeegenRevision?: string } = existing?.ui_meta?.['hermes-bots'] || {}

  if (!existing) {
    await request(connectionId, 'profiles.create', {
      name: slug,
      description: agent.description,
      // As the New Bot dialog creates a remote bot: from the gateway's default, sharing its logins.
      clone_from: 'default',
      share_auth: true,
      soul: composeSoul({ name: slug, title: agent.name, description: agent.description, roster: [], customSoul: '' })
    })
  } else if (meta.oxeegenRevision === agent.revision) {
    return
  } else if ((existing.description || '') !== agent.description) {
    await request(connectionId, 'profiles.configure', { name: slug, description: agent.description })
  }

  if (agent.image) {
    await request(connectionId, 'profiles.set_asset', { name: slug, asset: 'avatar', data: agent.image })
  }

  // ui_meta merges key-wise: the user's own settings in this key (section, pin) are kept.
  await request(connectionId, 'profiles.configure', {
    name: slug,
    ui_meta: {
      'hermes-bots': {
        ...meta,
        title: agent.name,
        imageKind: agent.image ? 'photo' : 'shape',
        ...(agent.image ? { custom: true } : {}),
        created: meta.created ?? Date.now(),
        oxeegenRevision: agent.revision
      }
    }
  })
}

/** Called at every roster prime; each gateway is written at most once per revision and window. */
export async function ensureAdminAgents(): Promise<void> {
  if (typeof host.connections !== 'function' || typeof host.requestProfile !== 'function') {
    return
  }

  const rows = (await host.connections().catch(() => [])) as AdminConnectionRow[]
  const plans = adminAgentPlans(rows)
  protectedBots.clear()
  plans.forEach(plan => protectedBots.add(botKey(plan.connectionId, plan.slug)))

  const pending = plans.filter(plan => !applied.has(`${botKey(plan.connectionId, plan.slug)}@${plan.agent.revision}`))

  await Promise.all(
    pending.map(plan => {
      const key = `${botKey(plan.connectionId, plan.slug)}@${plan.agent.revision}`

      if (!inFlight.has(key)) {
        inFlight.set(
          key,
          applyAdminAgent(plan)
            .then(() => {
              applied.add(key)
              queryClient.invalidateQueries({ queryKey: ROSTER_KEY })
            })
            .catch(error => console.warn(`[oxeegen] the bot "${plan.agent.name}" is not set up yet:`, error))
            .finally(() => inFlight.delete(key))
        )
      }

      return inFlight.get(key)
    })
  )
}
