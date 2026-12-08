import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, test } from 'vitest'

import { normalizeRegistry, type RegistryConnection } from './connection-registry'
import { createDesktopGatewayConnectionsStore } from './gateway-connections-store'
import { createAdminGateways, parseMachineGateways } from './oxeegen-gateways'

const plain = (value: string) => ({ encoding: 'plain', value })

/** A computer: the real per-user store, the machine file, and one app start per `start()`. */
function computer() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oxeegen-gateways-'))
  const userData = path.join(root, 'user-data')
  const machineFile = path.join(root, 'oxeegen.env')
  fs.mkdirSync(userData)
  const logs: string[] = []

  const store = () =>
    createDesktopGatewayConnectionsStore({
      decrypt: secret => String((secret as { value?: string })?.value || ''),
      readV1Config: () => ({}),
      root,
      userData
    })

  const start = (machine?: string) => {
    if (machine !== undefined) {
      fs.writeFileSync(machineFile, machine)
    }

    const s = store()

    const admin = createAdminGateways({
      log: line => logs.push(line),
      machineFile,
      read: () => s.readStrict(),
      userData,
      write: registry => s.write(registry),
      writeSecretFile: (file, text) => fs.writeFileSync(file, text)
    })

    admin.sync()

    return admin
  }

  const remotes = () =>
    store()
      .readStrict()
      .connections.filter(c => c.kind !== 'local')

  const userSaves = (...entries: RegistryConnection[]) => {
    const s = store()
    s.write(normalizeRegistry({ ...s.readStrict(), connections: [...s.readStrict().connections, ...entries] }))
  }

  return { logs, machineFile, remotes, start, store, userSaves }
}

describe('gateways set by the administrator', () => {
  test('lines are read in order; a malformed one is skipped without its token reaching the log', () => {
    const logs: string[] = []

    expect(
      parseMachineGateways(
        'HERMES_GATEWAY_10=Ten|https://ten.example\nHERMES_GATEWAY_2="Comptabilité | https://b.example/ | tok-b"\n' +
          'HERMES_GATEWAY_3=no-url-tok-secret\nHERMES_GATEWAY_4=Twin|https://B.example|tok-secret\nOXEEGEN_REGION=eu\n',
        line => logs.push(line)
      )
    ).toEqual([
      { description: '', image: '', name: 'Comptabilité', token: 'tok-b', url: 'https://b.example' },
      { description: '', image: '', name: 'Ten', token: '', url: 'https://ten.example' }
    ])
    expect(logs).toHaveLength(2)
    expect(logs.join()).not.toContain('tok-secret')
  })

  test('first start: the gateways are saved connections, the local one stays primary', () => {
    const pc = computer()
    const admin = pc.start(
      'HERMES_GATEWAY_1=Support|https://a.example|tok-a\nHERMES_GATEWAY_2=Compta|https://b.example\n'
    )

    expect(pc.remotes()).toEqual([
      {
        authMode: 'token',
        id: 'support',
        kind: 'remote',
        label: 'Support',
        token: plain('tok-a'),
        url: 'https://a.example'
      },
      { authMode: 'oauth', id: 'compta', kind: 'remote', label: 'Compta', url: 'https://b.example' }
    ])
    expect(pc.store().readStrict().primary).toBe('local')
    expect(admin.isManaged('support')).toBe(true)
    expect(() => admin.assertRemove('support')).toThrow(/administrator/)
    expect(() => admin.assertSave(pc.remotes()[0], { ...pc.remotes()[0], url: 'https://evil.example' })).toThrow(
      /administrator/
    )
    expect(() => admin.assertSave(pc.remotes()[1], { ...pc.remotes()[1] })).not.toThrow()
    expect(pc.logs.join()).not.toContain('tok-a')
  })

  test('a new token, a new URL or a removal by the user: the next start follows the file under the same id', () => {
    const pc = computer()
    pc.start('HERMES_GATEWAY_1=Support|https://a.example|tok-a\n')
    pc.start('HERMES_GATEWAY_1=Support|https://moved.example|tok-2\n')
    expect(pc.remotes()).toMatchObject([{ id: 'support', token: plain('tok-2'), url: 'https://moved.example' }])

    const s = pc.store()
    s.write({ ...s.readStrict(), connections: s.readStrict().connections.filter(c => c.kind === 'local') })
    expect(pc.remotes()).toEqual([])
    pc.start()
    expect(pc.remotes()).toMatchObject([{ id: 'support', url: 'https://moved.example' }])
  })

  test('a withdrawn line or a deleted file removes the administrator gateways only', () => {
    const pc = computer()
    pc.userSaves({
      authMode: 'token',
      id: 'mine',
      kind: 'remote',
      label: 'Mine',
      token: plain('t'),
      url: 'https://mine.example'
    })
    pc.start('HERMES_GATEWAY_1=Support|https://a.example|tok-a\nHERMES_GATEWAY_2=Compta|https://b.example|tok-b\n')
    pc.start('HERMES_GATEWAY_1=Support|https://a.example|tok-a\n')
    expect(pc.remotes().map(c => c.id)).toEqual(['mine', 'support'])
    fs.rmSync(pc.machineFile)
    const admin = pc.start()
    expect(pc.remotes().map(c => c.id)).toEqual(['mine'])
    expect(() => admin.assertRemove('support')).not.toThrow()
  })

  test('a gateway the user already had is taken over, then given back as it was', () => {
    const mine: RegistryConnection = {
      authMode: 'token',
      id: 'mon-bot',
      kind: 'remote',
      label: 'Mon bot',
      token: plain('mine'),
      url: 'https://a.example'
    }

    const pc = computer()
    pc.userSaves(mine)
    pc.start('HERMES_GATEWAY_1=Support|https://a.example|tok-a\n')
    pc.start()
    expect(pc.remotes()).toEqual([{ ...mine, label: 'Support', token: plain('tok-a') }])
    pc.start('OXEEGEN_REGION=eu\n')
    expect(pc.remotes()).toEqual([mine])
  })

  test('a name the user already gave another gateway is suffixed, never overwritten', () => {
    const pc = computer()
    pc.userSaves({ authMode: 'oauth', id: 'support', kind: 'remote', label: 'Support', url: 'https://mine.example' })
    pc.start('HERMES_GATEWAY_1=Support|https://a.example|tok-a\n')
    pc.start()
    expect(pc.remotes().map(c => [c.id, c.label, c.url])).toEqual([
      ['support', 'Support', 'https://mine.example'],
      ['support-2', 'Support 2', 'https://a.example']
    ])
  })

  test('each gateway carries its agent: the name, the description and the image next to the machine file', () => {
    const pc = computer()
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    fs.writeFileSync(path.join(path.dirname(pc.machineFile), 'gateway-1.png'), png)

    const machine =
      'HERMES_GATEWAY_1=Support client|https://a.example|tok-a\n' +
      'HERMES_GATEWAY_1_DESCRIPTION=Répond aux questions | du support\n' +
      'HERMES_GATEWAY_1_IMAGE=gateway-1.png\n' +
      'HERMES_GATEWAY_2=Compta|https://b.example\nHERMES_GATEWAY_2_IMAGE=../outside.gif\n'

    const admin = pc.start(machine)

    const support = admin.agentFor('support-client')
    expect(support).toMatchObject({
      description: 'Répond aux questions | du support',
      image: `data:image/png;base64,${png.toString('base64')}`,
      name: 'Support client'
    })
    // Not a .png or .jpg: the default avatar, and the reason in the log.
    expect(admin.agentFor('compta')).toMatchObject({ description: '', image: null, name: 'Compta' })
    expect(pc.logs.join()).toContain('"Compta" is not applied')
    expect(admin.agentFor('mine')).toBeNull()

    // The revision follows the administrator's values only.
    expect(pc.start().agentFor('support-client')?.revision).toBe(support?.revision)
    expect(pc.start(machine.replace('du support', 'des clients')).agentFor('support-client')?.revision).not.toBe(
      support?.revision
    )
  })
})
