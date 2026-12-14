import { describe, expect, it } from 'vitest'

import { retireSetupInstall } from './oxeegen-retire-setup'

const msiStamp = { payload: 'bundled', source: 'ci', updateMechanism: 'external' } as const
const setupStamp = { payload: 'bundled', source: 'ci', updateMechanism: 'electron-updater' } as const

// `reg query HKCU\...\Uninstall /s` as Windows prints it: the setup.exe, a commit build, another app.
const REG = [
  '',
  'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\95bcdd17-79ba-549d-a737-2dd44447cb78',
  '    DisplayName    REG_SZ    Oxee Hermes',
  '    DisplayVersion    REG_SZ    0.8.1',
  '    UninstallString    REG_SZ    "C:\\Users\\u\\AppData\\Local\\Programs\\Oxee Hermes\\Uninstall Oxee Hermes.exe" /currentuser',
  '    QuietUninstallString    REG_SZ    "C:\\Users\\u\\AppData\\Local\\Programs\\Oxee Hermes\\Uninstall Oxee Hermes.exe" /currentuser /S',
  '',
  'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ff09113b-8fd2-5c90-adb6-1b5b0956b7a6',
  '    DisplayName    REG_SZ    Oxee Hermes 910f190',
  '    QuietUninstallString    REG_SZ    "C:\\Users\\u\\AppData\\Local\\Programs\\Oxee Hermes 910f190\\Uninstall.exe" /currentuser /S',
  '',
  'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Other',
  '    DisplayName    REG_SZ    Something else',
  ''
].join('\r\n')

function run(stamp: object | null, reg = REG, exists = true) {
  const launched: Array<[string, string[]]> = []
  const logs: string[] = []

  return retireSetupInstall({
    platform: 'win32',
    stamp: stamp as never,
    queryUninstallEntries: async () => reg,
    exists: () => exists,
    launch: (exe, args) => launched.push([exe, args]),
    log: message => logs.push(message)
  }).then(found => ({ found, launched, logs }))
}

describe('the .msi retires the setup.exe install of the user who launches it', () => {
  it('runs the setup.exe uninstaller silently, for this user only', async () => {
    const { launched, logs } = await run(msiStamp)

    expect(launched).toEqual([
      ['C:\\Users\\u\\AppData\\Local\\Programs\\Oxee Hermes\\Uninstall Oxee Hermes.exe', ['/currentuser', '/S']]
    ])
    expect(logs.join('\n')).toContain('0.8.1')
  })

  it('adds /S when the entry has no silent command', async () => {
    const reg = REG.replace(/^.*QuietUninstallString.*Oxee Hermes\.exe.*$/m, '')
    const { launched } = await run(msiStamp, reg)

    expect(launched[0][1]).toEqual(['/currentuser', '/S'])
  })

  it('leaves commit builds and other apps alone', async () => {
    const reg = REG.split('\r\n\r\n')
      .filter(block => !block.includes('95bcdd17'))
      .join('\r\n\r\n')

    expect((await run(msiStamp, reg)).launched).toEqual([])
  })

  it('never runs from the setup.exe itself, a commit build or another OS', async () => {
    expect((await run(setupStamp)).launched).toEqual([])
    expect((await run({ ...msiStamp, source: 'commit-build' })).launched).toEqual([])
    expect((await run(null)).launched).toEqual([])
    expect(
      await retireSetupInstall({
        platform: 'darwin',
        stamp: msiStamp,
        queryUninstallEntries: async () => REG,
        launch: () => {
          throw new Error('launched')
        },
        log: () => {}
      })
    ).toBeNull()
  })

  it('does nothing when the listed uninstaller is gone', async () => {
    const { launched, logs } = await run(msiStamp, REG, false)

    expect(launched).toEqual([])
    expect(logs.join('\n')).toContain('missing')
  })
})
