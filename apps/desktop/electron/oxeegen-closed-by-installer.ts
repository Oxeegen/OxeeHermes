import { statSync } from 'node:fs'

interface PreviousRun {
  startedAt?: number
  version?: string
}

/**
 * Oxee Hermes: an installer, not a crash, ended the previous run. The .msi stops the app by force
 * before it replaces files (OxeegenCloseApp), which leaves the run state as a crash would. It shows
 * as another version, or, when the same version is redeployed with new settings, as a machine
 * configuration file written since that run started.
 */
export function closedByInstaller(previous: PreviousRun, version: string, machineFile: string): boolean {
  if (previous.version !== undefined && previous.version !== version) {
    return true
  }

  const written = statSync(machineFile, { throwIfNoEntry: false })?.mtimeMs

  return written !== undefined && previous.startedAt !== undefined && written > previous.startedAt
}
