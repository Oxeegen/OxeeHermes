import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { ThemeProvider, useTheme } from '@/themes/context'

import { PortalThemeToggle } from './theme-toggle'

let mode: string | undefined

function Probe() {
  mode = useTheme().resolvedMode

  return null
}

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

it('flips the whole app between light and dark from the rail foot', () => {
  render(
    <ThemeProvider>
      <Probe />
      <PortalThemeToggle />
    </ThemeProvider>
  )
  const toggle = screen.getByRole('button', { name: 'Toggle light / dark' })
  const first = mode

  fireEvent.click(toggle)
  expect(mode).toBe(first === 'dark' ? 'light' : 'dark')

  fireEvent.click(toggle)
  expect(mode).toBe(first)
})
