import { existsSync, readFileSync } from 'node:fs'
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
 *   HERMES_GATEWAY_2=Compta|https://compta.client.com        (no token: each user signs in)
 *
 * At every start the saved-gateways list is brought in line with the file: added, updated, put back
 * if it was removed, withdrawn when its line goes. `oxeegen-gateways.json` in userData remembers
 * which entries are the administrator's, so withdrawing never touches a gateway the user added. A
 * gateway the user already had (same URL) is taken over, and given back as it was when withdrawn.
 */
export interface AdminGateway {
  name: string
  token: string
  url: string
}

interface AdminGatewayRecord {
  /** The user's own entry this one took over. */
  adopted?: RegistryConnection
  id: string
  name: string
}

const RECORD_FILE = 'oxeegen-gateways.json'

export function parseMachineGateways(text: string, log: (message: string) => void = () => {}): AdminGateway[] {
  const gateways: AdminGateway[] = []

  const lines = [...parseEnv(text)].flatMap(([key, value]) => {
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

    gateways.push({ name, token: token.join('|'), url })
  }

  return gateways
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

      deps.log(`[oxeegen] gateways set by the administrator: ${records.map(record => record.name).join(', ') || 'none'}`)
    } catch (error) {
      deps.log(`[oxeegen] the administrator's gateways are not applied: ${(error as Error).message}`)
    }
  }

  return {
    assertRemove: id => {
      if (isManaged(id)) {
        throw refusal()
      }
    },
    assertSave: (before, after) => {
      if (before && isManaged(before.id) && (before.label !== after.label || connectionDialFieldsChanged(before, after))) {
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
