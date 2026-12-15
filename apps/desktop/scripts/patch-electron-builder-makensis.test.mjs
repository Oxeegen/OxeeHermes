import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { expect, it } from 'vitest'

import { patchNsisTarget, replacement } from './patch-electron-builder-makensis.mjs'

const require = createRequire(import.meta.url)
const nsisTarget = path.join(path.dirname(require.resolve('app-builder-lib')), 'targets', 'win', 'nsis', 'NsisTarget.js')

it('the pinned electron-builder takes the makensis.exe patch, so a version bump fails here before a release', () => {
  expect(patchNsisTarget(fs.readFileSync(nsisTarget, 'utf8'))).toContain(replacement)
})

it('the bundle wrapper becomes its windows makensis.exe, with the NSISDIR the wrapper sets', () => {
  const body = replacement.split('\n').slice(1).join('\n')
  const resolve = new Function('path', 'makensis', `${body}\nreturn makensis`)
  const makensis = resolve(path.win32, { path: 'C:\\tools\\nsis\\makensis.cmd' })
  expect(makensis).toEqual({ path: 'C:\\tools\\nsis\\windows\\makensis.exe', env: { NSISDIR: 'C:\\tools\\nsis\\windows' } })
  const exe = { path: '/tools/nsis/makensis', env: { A: '1' } }
  expect(resolve(path.posix, exe)).toBe(exe)
})

it('a changed electron-builder fails loudly instead of running the .cmd again', () => {
  expect(() => patchNsisTarget('export class NsisTarget {}')).toThrow(/makensis shape changed/)
})
