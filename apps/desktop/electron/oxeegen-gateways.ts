import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { normalizeRemoteBaseUrl } from './connection-config'
import {
  connectionDialFieldsChanged,
  type ConnectionRegistry,
  normalizeConnectionInput,
  type RegistryConnection,
  removeConnection,
  uniqueLabel,
  upsertConnection
} from './connection-registry'
import { MACHINE_CONFIG_FILE, machineConfigDir, parseEnv } from './oxeegen-managed'

/**
 * Remote gateways an administrator sets for every user of the computer, in the machine file
 * (oxeegen-managed.ts) next to the Oxeegen key. Their agents are the user's bots at first start:
 *
 *   HERMES_GATEWAY_1=Support|https://support.client.com|<session token>
 *   HERMES_GATEWAY_1_DESCRIPTION=Answers the client's support questions   (optional)
 *   HERMES_GATEWAY_1_IMAGE=gateway-1.png                     (optional: a file next to the machine file)
 *   HERMES_GATEWAY_2=Compta|https://compta.client.com        (no token: each user signs in)
 *
 * The name is the gateway's and its agent's: the Bots plugin (oxeegen-admin-agents.ts) gives the
 * gateway's own agent (its default profile) that name as its title, that description and that
 * image as its avatar. One gateway, one bot.
 *
 * At every start the saved-gateways list is brought in line with the file: added, updated, put back
 * if it was removed, withdrawn when its line goes. `oxeegen-gateways.json` in userData remembers
 * which entries are the administrator's, so withdrawing never touches a gateway the user added. A
 * gateway the user already had (same URL) is taken over, and given back as it was when withdrawn.
 */
export interface AdminGateway {
  description: string
  /** File name of the agent's image, in the machine file's folder. */
  image: string
  name: string
  token: string
  url: string
}

/** The agent an administrator's gateway carries, as the renderer receives it. */
export interface AdminAgent {
  description: string
  /** Data URL, or null for the default avatar. */
  image: null | string
  name: string
  /** Changes when the administrator changes the name, the description or the image. */
  revision: string
}

interface AdminGatewayRecord {
  /** The user's own entry this one took over. */
  adopted?: RegistryConnection
  id: string
  name: string
}

const RECORD_FILE = 'oxeegen-gateways.json'
const IMAGE_TYPES: Record<string, string> = { '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png' }
// The gateway's asset store refuses an avatar over 2 MB.
const IMAGE_MAX_BYTES = 2_000_000

export function parseMachineGateways(text: string, log: (message: string) => void = () => {}): AdminGateway[] {
  const gateways: AdminGateway[] = []

  const values = parseEnv(text)

  const lines = [...values].flatMap(([key, value]) => {
    const index = /^HERMES_GATEWAY_(\d+)$/.exec(key)?.[1]

    return index && value ? [{ index: Number(index), key, value }] : []
  })

  for (const { key, value } of lines.sort((a, b) => a.index - b.index)) {
    const [name = '', rawUrl = '', ...token] = value.split('|').map(part => part.trim())
    let url = ''

    try {
      url = normalizeRemoteBaseUrl(rawUrl)
    } catch {
      // Reported below; the value itself may carry a token and stays out of the log.
    }

    if (!name || !url || gateways.some(gateway => urlKey(gateway.url) === urlKey(url))) {
      log(`[oxeegen] ${key} is not applied: expected Name|https://gateway|token, one line per URL`)

      continue
    }

    gateways.push({
      description: values.get(`${key}_DESCRIPTION`) ?? '',
      image: values.get(`${key}_IMAGE`) ?? '',
      name,
      token: token.join('|'),
      url
    })
  }

  return gateways
}

/** The agent of an administrator's gateway; an image that cannot be read leaves the default avatar. */
export function readAdminAgent(
  gateway: AdminGateway,
  machineDir: string,
  log: (message: string) => void = () => {}
): AdminAgent {
  let image: null | string = null

  if (gateway.image) {
    // A bare file name: the image sits next to the machine file, in the folder only administrators write.
    const file = path.join(machineDir, path.basename(gateway.image))
    const type = IMAGE_TYPES[path.extname(file).toLowerCase()]

    try {
      if (!type) {
        throw new Error('expected a .png or .jpg file')
      }

      if (statSync(file).size > IMAGE_MAX_BYTES) {
        throw new Error('larger than 2 MB')
      }

      image = `data:${type};base64,${readFileSync(file).toString('base64')}`
    } catch (error) {
      log(`[oxeegen] the image of the agent "${gateway.name}" is not applied: ${(error as Error).message}`)
    }
  }

  const revision = createHash('sha256')
    .update(JSON.stringify([gateway.name, gateway.description, image]))
    .digest('hex')
    .slice(0, 16)

  return { description: gateway.description, image, name: gateway.name, revision }
}

function urlKey(url: unknown): string {
  return String(url || '')
    .trim()
    .replace(/\/+$/, '')
    .toLowerCase()
}

export function reconcileAdminGateways(
  registry: ConnectionRegistry,
  records: AdminGatewayRecord[],
  wanted: AdminGateway[],
  log: (message: string) => void = () => {}
): { records: AdminGatewayRecord[]; registry: ConnectionRegistry } {
  const sameUrl = (gateway: AdminGateway) =>
    registry.connections.find(c => (c.kind === 'remote' || c.kind === 'cloud') && urlKey(c.url) === urlKey(gateway.url))

  const claimed = new Set(wanted.flatMap(gateway => sameUrl(gateway)?.id ?? []))
  const kept: AdminGatewayRecord[] = []

  // Withdrawn gateways go first: one that gives its name or URL up must not collide with a new line.
  const targets = wanted.map(gateway => {
    const byUrl = sameUrl(gateway)

    if (byUrl) {
      const known = records.find(record => record.id === byUrl.id)

      return { adopted: known ? known.adopted : byUrl, gateway, id: byUrl.id }
    }

    // The same name at a new URL is the same gateway, moved: its id (the bot chats' owner) stays.
    const moved = records.find(record => record.name === gateway.name && !claimed.has(record.id))

    if (moved) {
      claimed.add(moved.id)
    }

    return { adopted: moved?.adopted, gateway, id: moved?.id }
  })

  let next = registry

  for (const record of records) {
    if (!claimed.has(record.id) && next.connections.some(c => c.id === record.id)) {
      next = record.adopted ? upsertConnection(next, record.adopted) : removeConnection(next, record.id)
    }
  }

  for (const { adopted, gateway, id } of targets) {
    const current = next.connections.find(c => c.id === id)

    try {
      const entry = normalizeConnectionInput(
        {
          authMode: gateway.token ? 'token' : 'oauth',
          headers: current?.headers,
          id,
          kind: 'remote',
          label: uniqueLabel(
            gateway.name,
            next.connections.filter(c => c.id !== id).map(c => c.label)
          ),
          token: gateway.token ? { encoding: 'plain', value: gateway.token } : undefined,
          url: gateway.url
        },
        next
      )

      next = upsertConnection(next, entry)
      kept.push({ ...(adopted ? { adopted } : {}), id: entry.id, name: gateway.name })
    } catch (error) {
      log(`[oxeegen] the administrator's gateway "${gateway.name}" is not applied: ${(error as Error).message}`)
    }
  }

  return { records: kept, registry: next }
}

export interface AdminGateways {
  /** The agent the administrator's gateway with this id carries. */
  agentFor: (id: string) => AdminAgent | null
  /** Throws when a save would change an entry the administrator set. */
  assertSave: (before: null | RegistryConnection | undefined, after: RegistryConnection) => void
  assertRemove: (id: string) => void
  isManaged: (id: string) => boolean
  sync: () => void
}

export function createAdminGateways(deps: {
  log: (message: string) => void
  machineFile: string
  read: () => ConnectionRegistry
  userData: string
  write: (registry: ConnectionRegistry) => void
  writeSecretFile: (file: string, text: string) => void
}): AdminGateways {
  const recordFile = path.join(deps.userData, RECORD_FILE)
  let records: AdminGatewayRecord[] = []
  let agents = new Map<string, AdminAgent>()
  const isManaged = (id: string) => records.some(record => record.id === id)
  const refusal = () => new Error('This gateway is set by your administrator.')

  function sync(): void {
    try {
      records = existsSync(recordFile) ? (JSON.parse(readFileSync(recordFile, 'utf8')) as AdminGatewayRecord[]) : []
      const text = existsSync(deps.machineFile) ? readFileSync(deps.machineFile, 'utf8') : ''
      const wanted = parseMachineGateways(text, deps.log)

      if (!wanted.length && !records.length) {
        return
      }

      const before = deps.read()
      const result = reconcileAdminGateways(before, records, wanted, deps.log)

      // The record first: an interrupted start must not leave the administrator's entry looking like the user's.
      if (JSON.stringify(result.records) !== JSON.stringify(records)) {
        deps.writeSecretFile(recordFile, JSON.stringify(result.records, null, 2))
        records = result.records
      }

      if (JSON.stringify(result.registry.connections) !== JSON.stringify(before.connections)) {
        deps.write(result.registry)
      }

      const machineDir = path.dirname(deps.machineFile)
      agents = new Map(
        records.flatMap(record => {
          const gateway = wanted.find(candidate => candidate.name === record.name)

          return gateway ? [[record.id, readAdminAgent(gateway, machineDir, deps.log)] as const] : []
        })
      )
      deps.log(
        `[oxeegen] gateways set by the administrator: ${records.map(record => record.name).join(', ') || 'none'}`
      )
    } catch (error) {
      deps.log(`[oxeegen] the administrator's gateways are not applied: ${(error as Error).message}`)
    }
  }

  return {
    agentFor: id => agents.get(id) ?? null,
    assertRemove: id => {
      if (isManaged(id)) {
        throw refusal()
      }
    },
    assertSave: (before, after) => {
      if (
        before &&
        isManaged(before.id) &&
        (before.label !== after.label || connectionDialFieldsChanged(before, after))
      ) {
        throw refusal()
      }
    },
    isManaged,
    sync
  }
}

/** Dev runs read the checkout's `.dev-home/machine`, never the system file. */
export function machineConfigFile(isPackaged: boolean, sourceRoot: string): string {
  return path.join(
    isPackaged ? machineConfigDir(process.platform, process.env) : path.join(sourceRoot, '.dev-home', 'machine'),
    MACHINE_CONFIG_FILE
  )
}
