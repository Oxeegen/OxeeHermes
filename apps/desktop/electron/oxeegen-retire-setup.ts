import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

import type { InstallStamp } from './install-stamp'

/**
 * The administrator's .msi installs per machine, the setup.exe per user, and the two never see
 * each other: a user who had the setup.exe ends up with two "Oxee Hermes" in Installed apps and
 * two Start menu entries. A deployed .msi runs as SYSTEM and cannot reach the users' profiles, so
 * the .msi app retires the setup.exe of whoever launches it, through that install's own silent
 * uninstaller. The uninstaller stops only the processes started from its own folder and removes
 * only that user's shortcuts; the user's data (%LOCALAPPDATA%\hermes-oxeegen) is shared by both
 * installs and stays (deleteAppDataOnUninstall: false).
 */

const UNINSTALL_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
const PRODUCT_NAME = 'Oxee Hermes'

export interface UninstallEntry {
  key: string
  values: Record<string, string>
}

export interface SetupUninstaller {
  key: string
  version: string
  exe: string
  args: string[]
}

/** The .msi build: the stamp the per-machine package writes (write-build-stamp.mjs). */
export function isMachineInstall(
  platform: NodeJS.Platform,
  stamp: Pick<InstallStamp, 'payload' | 'source' | 'updateMechanism'> | null | undefined
): boolean {
  return (
    platform === 'win32' &&
    stamp?.payload === 'bundled' &&
    stamp.updateMechanism === 'external' &&
    stamp.source !== 'commit-build'
  )
}

/** `reg query <key> /s` output: one block per subkey, `    Name    REG_SZ    Value` lines. */
export function parseRegQuery(output: string): UninstallEntry[] {
  const entries: UninstallEntry[] = []
  let current: UninstallEntry | null = null

  for (const line of output.split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) {
      current = { key: line.trim(), values: {} }
      entries.push(current)
      continue
    }

    const value = /^\s+(.+?)\s{4}REG_(?:SZ|EXPAND_SZ)\s{4}(.*)$/.exec(line)

    if (current && value) {
      current.values[value[1]] = value[2]
    }
  }

  return entries
}

/** `"C:\path\Uninstall Oxee Hermes.exe" /currentuser /S` → the exe and its arguments. */
export function splitCommand(command: string): { exe: string; args: string[] } | null {
  const match = /^\s*"([^"]+)"\s*(.*)$/.exec(command) ?? /^\s*(\S+)\s*(.*)$/.exec(command)

  return match ? { exe: match[1], args: match[2].split(/\s+/).filter(Boolean) } : null
}

/**
 * The setup.exe install of this user: the NSIS entry named exactly "Oxee Hermes" (a commit
 * build carries its commit in the name, the .msi registers per machine as a Windows Installer
 * product). Its silent command, or the plain one with /S added.
 */
export function findSetupUninstaller(entries: UninstallEntry[]): SetupUninstaller | null {
  for (const { key, values } of entries) {
    if (values.DisplayName !== PRODUCT_NAME || values.WindowsInstaller === '1') {
      continue
    }

    const quiet = values.QuietUninstallString ? splitCommand(values.QuietUninstallString) : null
    const plain = values.UninstallString ? splitCommand(values.UninstallString) : null
    const command = quiet ?? (plain && { exe: plain.exe, args: [...plain.args, '/S'] })

    if (command && /\.exe$/i.test(command.exe)) {
      return { key, version: values.DisplayVersion || '?', ...command }
    }
  }

  return null
}

export interface RetireSetupDeps {
  platform: NodeJS.Platform
  stamp: Pick<InstallStamp, 'payload' | 'source' | 'updateMechanism'> | null | undefined
  queryUninstallEntries?: () => Promise<string>
  exists?: (file: string) => boolean
  launch?: (exe: string, args: string[]) => void
  log: (message: string) => void
}

function queryHkcuUninstall(): Promise<string> {
  return new Promise(resolve => {
    execFile('reg.exe', ['query', UNINSTALL_KEY, '/s'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (_e, out) =>
      resolve(String(out || ''))
    )
  })
}

function launchDetached(exe: string, args: string[]): void {
  spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref()
}

/** Returns the uninstaller started, or null when there is nothing to retire. */
export async function retireSetupInstall(deps: RetireSetupDeps): Promise<SetupUninstaller | null> {
  if (!isMachineInstall(deps.platform, deps.stamp)) {
    return null
  }

  const found = findSetupUninstaller(parseRegQuery(await (deps.queryUninstallEntries ?? queryHkcuUninstall)()))

  if (!found) {
    return null
  }

  if (!(deps.exists ?? existsSync)(found.exe)) {
    deps.log(`[oxeegen] setup.exe install ${found.version} listed but its uninstaller is missing: ${found.exe}`)

    return null
  }

  deps.log(`[oxeegen] retiring the setup.exe install ${found.version} of this user (the .msi replaces it)`)
  ;(deps.launch ?? launchDetached)(found.exe, found.args)

  return found
}
