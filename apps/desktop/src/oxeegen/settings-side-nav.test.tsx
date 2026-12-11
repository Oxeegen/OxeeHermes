import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SettingsView } from '@/app/settings'
import { $shellChoice } from '@/store/shell-variant'

function LocationProbe() {
  const { pathname, search } = useLocation()

  return <output data-testid="location">{`${pathname}${search}`}</output>
}

function openSettings(entry: string) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SettingsView onClose={vi.fn()} />
        <LocationProbe />
      </QueryClientProvider>
    </MemoryRouter>
  )
}

const sideNav = () => document.querySelector<HTMLElement>('[data-slot="settings-side-nav"]')
const homeRows = () =>
  [...screen.getByTestId('settings-home').querySelectorAll('.global-settings-link-row')].map(
    row => row.querySelector('.global-settings-link-row-title')?.textContent ?? ''
  )

const originalDesktop = window.hermesDesktop

beforeEach(() => {
  $shellChoice.set(true)
  window.hermesDesktop = {
    ...originalDesktop,
    api: vi.fn(async () => ({ ok: false, status: 503, error: 'offline' }))
  } as typeof window.hermesDesktop
})

afterEach(() => {
  cleanup()
  window.hermesDesktop = originalDesktop
  $shellChoice.set(null)
})

describe('the Settings destinations stay on the left of every redesign Settings page', () => {
  it('lists the home destinations beside a page, the open one marked, and crosses to another', () => {
    openSettings('/settings')
    const destinations = homeRows()
    cleanup()

    openSettings('/settings?tab=config%3Aappearance&page=general')
    const nav = sideNav()!
    const buttons = within(nav).getAllByRole('button')

    expect(buttons.map(button => button.textContent)).toEqual(destinations)
    expect(within(nav).getByRole('button', { current: 'page' }).textContent).toBe('Appearance')

    fireEvent.click(within(nav).getByRole('button', { name: 'Notifications' }))

    expect(screen.getByTestId('location').textContent).toContain('tab=notifications')
    expect(within(sideNav()!).getByRole('button', { current: 'page' }).textContent).toBe('Notifications')
  })

  it('leaves the home itself as the one list, without a second one beside it', () => {
    openSettings('/settings')

    expect(screen.getByTestId('settings-home')).toBeTruthy()
    expect(sideNav()).toBeNull()
  })

  it('keeps the classic shell on its own navigation', () => {
    $shellChoice.set(false)
    openSettings('/settings?tab=config%3Aappearance')

    expect(sideNav()).toBeNull()
  })
})
