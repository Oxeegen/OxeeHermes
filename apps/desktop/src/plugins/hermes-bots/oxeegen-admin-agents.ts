/**
 * Oxee Hermes: the bots an administrator deploys with the .msi.
 *
 * Each remote gateway the machine file sets (electron/oxeegen-gateways.ts) carries an agent: a name
 * (the gateway's too), an optional description and an optional image. One gateway is one agent:
 * they are applied to the gateway's own agent, its default profile, as its title, description and
 * avatar. Its soul, sessions and settings stay as they are. A second profile would show the user
 * two bots for the one agent the administrator deployed. The revision the administrator's values
 * were applied at is kept in the profile's ui_meta, so the gateway is written once per change, not
 * at every start, and every Desktop pointing at the same gateway agrees on it.
 *
 * A gateway that cannot be reached yet (a user who has not signed in) is tried again at the next
 * roster prime. Users cannot delete the bot.
 */

import { host, queryClient } from '@hermes/plugin-sdk'

import { $botMeta, mirrorOrbAppearanceToPortal, persistBotMetaSnapshot, ROSTER_KEY } from './data'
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
}

/** The gateway's own agent, which the administrator's agent is. */
const GATEWAY_AGENT = 'default'

const applied = new Set<string>()
const inFlight = new Map<string, Promise<void>>()
const protectedBots = new Set<string>()

const botKey = (connectionId: string, profile: string) => `${connectionId}::${profile}`
const planKey = (plan: AgentPlan) => `${botKey(plan.connectionId, GATEWAY_AGENT)}@${plan.agent.revision}`

/** Whether this roster row is a bot an administrator deployed, which the user cannot delete. */
export function isAdminAgentBot(bot: Pick<RosterRow, 'connectionId' | 'name' | 'route'>): boolean {
  const connectionId = bot.route?.connectionId || bot.connectionId || ''

  return Boolean(connectionId) && protectedBots.has(botKey(connectionId, bot.route?.profile || bot.name))
}

export function adminAgentPlans(rows: AdminConnectionRow[]): AgentPlan[] {
  return rows.flatMap(row => (row.adminAgent?.name ? [{ agent: row.adminAgent, connectionId: row.id }] : []))
}

type Request = <T>(connectionId: string, method: string, params: Record<string, unknown>) => Promise<T>

const requestOn: Request = (connectionId, method, params) =>
  host.requestProfile({ connectionId, mode: 'remote', profile: 'default', targetProfile: 'default' }, method, params)

/** Brings the gateway's bot in line with the administrator's agent. */
export async function applyAdminAgent(plan: AgentPlan, request: Request = requestOn): Promise<void> {
  const { agent, connectionId } = plan
  const name = GATEWAY_AGENT
  const listed = await request<{ profiles?: RosterRow[] }>(connectionId, 'profiles.list', {})
  const existing = (listed?.profiles || []).find(profile => profile.name === name)
  const meta: BotMeta & { oxeegenRevision?: string } = existing?.ui_meta?.['hermes-bots'] || {}

  if (meta.oxeegenRevision === agent.revision) {
    return
  }

  if (agent.description && (existing?.description || '') !== agent.description) {
    await request(connectionId, 'profiles.configure', { name, description: agent.description })
  }

  if (agent.image) {
    await request(connectionId, 'profiles.set_asset', { name, asset: 'avatar', data: agent.image })
  }

  // ui_meta merges key-wise: the user's own settings in this key (section, pin) are kept. Without
  // an image the agent keeps the look it has.
  await request(connectionId, 'profiles.configure', {
    name,
    ui_meta: {
      'hermes-bots': {
        ...meta,
        title: agent.name,
        ...(agent.image ? { imageKind: 'photo', custom: true } : {}),
        created: meta.created ?? Date.now(),
        oxeegenRevision: agent.revision
      }
    }
  })
}

/** The roster may have read the gateway's former avatar before the administrator's was written,
 *  and a cached avatar is not read again: the bot shows the image it now has on the gateway. */
function showAdminAgentImage({ agent, connectionId }: AgentPlan): void {
  if (!agent.image) {
    return
  }

  const key = botKey(connectionId, GATEWAY_AGENT)
  const current = $botMeta.get()

  if (current[key]?.image !== agent.image) {
    $botMeta.set({ ...current, [key]: { ...current[key], image: agent.image } })
    void persistBotMetaSnapshot($botMeta.get(), true)
  }

  mirrorOrbAppearanceToPortal(GATEWAY_AGENT, { image: agent.image }, connectionId)
}

/** Called at every roster prime; each gateway is written at most once per revision and window. */
export async function ensureAdminAgents(): Promise<void> {
  if (typeof host.connections !== 'function' || typeof host.requestProfile !== 'function') {
    return
  }

  const rows = (await host.connections().catch(() => [])) as AdminConnectionRow[]
  const plans = adminAgentPlans(rows)
  protectedBots.clear()
  plans.forEach(plan => protectedBots.add(botKey(plan.connectionId, GATEWAY_AGENT)))

  const pending = plans.filter(plan => !applied.has(planKey(plan)))

  await Promise.all(
    pending.map(plan => {
      const key = planKey(plan)

      if (!inFlight.has(key)) {
        inFlight.set(
          key,
          applyAdminAgent(plan)
            .then(() => {
              applied.add(key)
              showAdminAgentImage(plan)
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
