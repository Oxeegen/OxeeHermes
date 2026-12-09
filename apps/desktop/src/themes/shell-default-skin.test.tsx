import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { $shellChoice } from '@/store/shell-variant'

import { type ThemeContextValue, ThemeProvider, useTheme } from './context'

const SKIN_KEY = 'hermes-desktop-theme-v2'

let seen: ThemeContextValue | null = null

function Probe() {
  seen = useTheme()

  return null
}

const mount = () =>
  render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>
  )

beforeEach(() => {
  window.localStorage.clear()
  $shellChoice.set(null)
})

afterEach(() => {
  cleanup()
  $shellChoice.set(null)
  seen = null
})

// Oxee Hermes: both shells open on the Oxeegen skin (presets.ts defaultSkinName); Portal stays a
// pick in the redesign.
it('paints both shells in the Oxeegen skin until the user picks one, without saving one', () => {
  mount()
  expect(seen?.themeName).toBe('oxeegen')
  expect(seen?.defaultThemeName).toBe('oxeegen')

  act(() => $shellChoice.set(false))
  expect(seen?.themeName).toBe('oxeegen')
  expect(seen?.defaultThemeName).toBe('oxeegen')

  act(() => $shellChoice.set(true))
  expect(seen?.themeName).toBe('oxeegen')
  expect(window.localStorage.getItem(SKIN_KEY)).toBeNull()
})

it('keeps an explicit pick in both shells', () => {
  mount()
  act(() => seen?.setTheme('everforest'))
  expect(seen?.themeName).toBe('everforest')

  act(() => $shellChoice.set(false))
  expect(seen?.themeName).toBe('everforest')
  expect(seen?.defaultThemeName).toBe('oxeegen')
})

it("lists the Oxeegen skin then main's skins in classic and adds Portal only in the redesign", () => {
  mount()
  expect(seen?.availableThemes.map(theme => theme.name).slice(0, 2)).toEqual(['oxeegen', 'portal'])

  act(() => $shellChoice.set(false))
  expect(seen?.availableThemes.map(theme => theme.name)).toEqual([
    'oxeegen',
    'nous',
    'github',
    'catppuccin',
    'everforest',
    'solarized',
    'nous-alt',
    'classic',
    'midnight',
    'ember',
    'mono',
    'noir',
    'slate',
    'cyberpunk'
  ])
})

it('paints a Portal pick as the classic default (Oxeegen) in classic and restores it with the redesign', () => {
  mount()
  act(() => seen?.setTheme('portal'))
  const stored = window.localStorage.getItem(SKIN_KEY)

  act(() => $shellChoice.set(false))
  expect(seen?.themeName).toBe('oxeegen')
  expect(window.localStorage.getItem(SKIN_KEY)).toBe(stored)

  act(() => $shellChoice.set(true))
  expect(seen?.themeName).toBe('portal')
})

it('refuses the Portal skin as an explicit classic pick', () => {
  $shellChoice.set(false)
  mount()
  act(() => seen?.setTheme('portal'))
  expect(seen?.themeName).toBe('oxeegen')
})
