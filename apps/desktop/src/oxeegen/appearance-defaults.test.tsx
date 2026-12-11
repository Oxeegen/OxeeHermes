// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** One fresh install: nothing stored, so every store opens on its stock default. */
async function freshStores() {
  window.localStorage.clear()
  vi.resetModules()

  return {
    bubble: await import('@/store/user-bubble-transparency'),
    density: await import('@/store/portal-density'),
    globalNav: await import('@/store/global-nav'),
    layout: await import('@/store/layout'),
    mode: await import('@/store/interface-mode'),
    reading: await import('@/store/portal-reading-width'),
    reasoning: await import('@/store/reasoning-disclosure'),
    rows: await import('@/store/session-list-density'),
    text: await import('@/store/chat-text-scale'),
    toolView: await import('@/store/tool-view'),
    zoom: await import('@/store/zoom')
  }
}

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

// The baseline appearance (Hermes-Desktop-Oxeegen-Customizations HANDOFF): what a new user sees.
describe('the baseline appearance on a fresh install', () => {
  it('opens compact, at 100% text and interface, solid bubbles, comfortable width, simple tool calls', async () => {
    const s = await freshStores()

    expect(s.density.$portalDensity.get()).toBe('compact')
    expect(s.rows.$sessionListDensity.get()).toBe('compact')
    expect(s.text.$chatTextScale.get()).toBe(100)
    expect(s.zoom.$zoomPercent.get()).toBe(100)
    expect(s.bubble.$userBubbleTransparency.get()).toBe(0)
    expect(s.reading.$portalReadingWidth.get()).toBe('comfortable')
    expect(s.toolView.$toolViewMode.get()).toBe('product')
  })

  it('opens in Advanced mode with the File Browser standing open', async () => {
    const s = await freshStores()

    expect(s.mode.$interfaceMode.get()).toBe('advanced')
    expect(s.layout.$fileBrowserOpen.get()).toBe(true)
  })

  it('hides code diffs and collapses thinking, both checked in Advanced mode', async () => {
    const s = await freshStores()

    expect(s.mode.$interfaceMode.get()).toBe('advanced')
    expect(s.toolView.$hideCodeDiffs.get()).toBe(true)
    expect(s.reasoning.$reasoningCollapsedByDefault.get()).toBe(true)
  })

  it('draws chat text a step under the redesign Figma sizes, not at them', async () => {
    await freshStores()

    expect(globalThis.document.documentElement.style.getPropertyValue('--chat-text-scale')).toBe('1')
    expect(Number(globalThis.document.documentElement.style.getPropertyValue('--chat-text-scale-relative'))).toBeCloseTo(100 / 110)
  })

  it('opens light on the Oxeegen skin even when the OS is dark', async () => {
    window.localStorage.clear()
    vi.resetModules()
    const original = window.matchMedia
    window.matchMedia = ((query: string) =>
        ({
          addEventListener: () => {},
          addListener: () => {},
          dispatchEvent: () => false,
          matches: query.includes('dark'),
          media: query,
          onchange: null,
          removeEventListener: () => {},
          removeListener: () => {}
        }) as MediaQueryList) as typeof window.matchMedia
    const { ThemeProvider, useTheme } = await import('@/themes/context')
    const seen: { mode?: string; skin?: string } = {}

    function Probe() {
      const theme = useTheme()
      seen.mode = theme.resolvedMode
      seen.skin = theme.themeName

      return null
    }

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    )

    expect(seen).toEqual({ mode: 'light', skin: 'oxeegen' })
    window.matchMedia = original
  })
})

describe('the left navigation', () => {
  it('opens folded to its icons on every launch, even after the user unfolded it', async () => {
    const first = await freshStores()

    expect(first.globalNav.$globalNavCollapsed.get()).toBe(true)
    first.globalNav.setGlobalNavCollapsed(false)

    vi.resetModules()
    const next = await import('@/store/global-nav')

    expect(next.$globalNavCollapsed.get()).toBe(true)
  })
})
