// Oxeegen: on Windows, electron-builder runs the NSIS bundle's makensis.cmd through cross-spawn,
// whose batch-file escaping (7.1+, the BatBadBut fix) doubles inner quotes, so makensis reads
// `-XVIAddVersionKey ... ProductName "Oxee Hermes"` as an unterminated string and the setup.exe
// build fails. The wrapper only sets NSISDIR to its windows\ folder and runs makensis.exe there,
// so run that executable directly with the same NSISDIR: an .exe gets the C runtime quoting
// makensis parses.
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const builderLib = path.dirname(require.resolve('app-builder-lib'))
const nsisTargetUrl = pathToFileURL(path.join(builderLib, 'targets', 'win', 'nsis', 'NsisTarget.js')).href

export const needle =
  '        const makensis = await getMakeNsisPath(this.packager.config.toolsets?.nsis, this.packager.buildResourcesDir);\n'

export const replacement =
  needle +
  '        if (makensis.path.endsWith("makensis.cmd")) {\n' +
  '            const nsisDir = path.join(path.dirname(makensis.path), "windows");\n' +
  '            makensis.path = path.join(nsisDir, "makensis.exe");\n' +
  '            makensis.env = { ...makensis.env, NSISDIR: nsisDir };\n' +
  '        }\n'

/** @param {string} source NsisTarget.js as shipped @returns {string} */
export function patchNsisTarget(source) {
  // An upstream shape change must fail the build, not quietly bring the .cmd back.
  if (!source.includes(needle)) throw new Error('NsisTarget makensis shape changed; revalidate patch-electron-builder-makensis.mjs')
  return source.replace(needle, replacement)
}

registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context)
    if (url !== nsisTargetUrl) return loaded
    return { ...loaded, source: patchNsisTarget(loaded.source.toString()) }
  }
})
