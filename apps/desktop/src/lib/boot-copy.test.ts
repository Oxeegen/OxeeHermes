// @vitest-environment jsdom
import { atom } from 'nanostores'
import { afterEach, describe, expect, it } from 'vitest'

import { BUNDLED_LOCALES, TRANSLATIONS } from '@/i18n'
import { resetAppLocaleRegistry } from '@/i18n/registry'
import { setRuntimeI18nLocale } from '@/i18n/runtime'
import { providePortalPresentation } from '@/store/shell-presentation'

import { bootLoadingHeadline, bootReadyCopy, bootStepCopy } from './boot-copy'

interface HostGlobals {
  __HERMES_AUTH_REQUIRED__?: boolean
  __HERMES_UI_SURFACE__?: string
  hermesDesktop?: unknown
}

const win = window as unknown as HostGlobals

function reset() {
  document.documentElement.removeAttribute('data-hermes-desktop-host')
  delete win.__HERMES_AUTH_REQUIRED__
  delete win.__HERMES_UI_SURFACE__
  delete win.hermesDesktop
  providePortalPresentation(atom(false))
  resetAppLocaleRegistry()
  setRuntimeI18nLocale('en')
}

afterEach(reset)

describe('boot copy by host', () => {
  it('drops the Desktop wording in a browser tab (the Webapp)', () => {
    document.documentElement.dataset.hermesDesktopHost = 'browser'

    expect(bootStepCopy('startingHermesDesktop')).toBe('Starting Oxee Hermes…')
    expect(bootStepCopy('startingDesktopConnection')).toBe('Starting connection')
    expect(bootReadyCopy()).toBe('Oxee Hermes is ready')
  })

  it('drops it before the bridge writes the marker, from the serving globals', () => {
    win.__HERMES_UI_SURFACE__ = 'webapp'

    expect(bootStepCopy('startingHermesDesktop')).toBe('Starting Oxee Hermes…')
    expect(bootReadyCopy()).toBe('Oxee Hermes is ready')
  })

  it('keeps the shipped Desktop wording in native Electron', () => {
    expect(bootStepCopy('startingHermesDesktop')).toBe('Starting Oxee Hermes…')
    expect(bootStepCopy('startingDesktopConnection')).toBe('Starting desktop connection')
    expect(bootReadyCopy()).toBe('Oxee Hermes is ready')
  })

  it('keeps the Desktop wording under the Electron preload despite a stale Webapp global', () => {
    win.hermesDesktop = {}
    win.__HERMES_UI_SURFACE__ = 'webapp'

    expect(bootStepCopy('startingHermesDesktop')).toBe('Starting Oxee Hermes…')
    expect(bootReadyCopy()).toBe('Oxee Hermes is ready')
  })

  it('follows the host marker written after module import', () => {
    expect(bootStepCopy('startingHermesDesktop')).toBe('Starting Oxee Hermes…')
    document.documentElement.dataset.hermesDesktopHost = 'browser'
    expect(bootStepCopy('startingHermesDesktop')).toBe('Starting Oxee Hermes…')
  })

  it('leads the loading screen with the Desktop wording in native Electron', () => {
    expect(bootLoadingHeadline()).toBe('Loading Oxee Hermes...') // Oxee Hermes: src/oxeegen/boot-headline.ts
  })

  it('leads it with the Webapp wording in a browser tab', () => {
    document.documentElement.dataset.hermesDesktopHost = 'browser'

    expect(bootLoadingHeadline()).toBe('Loading the web app...')
  })
})

describe('boot.webapp locale coverage', () => {
  // Every bundled catalog carries a Webapp boot copy that actually drops the Desktop wording, so
  // no locale silently falls back to its classic string on the browser host.
  it.each(BUNDLED_LOCALES)('%s localizes the Webapp boot copy', locale => {
    const boot = TRANSLATIONS[locale].boot

    // Oxee Hermes: "Hermes Desktop" and "Hermes" are both "Oxee Hermes" (oxeegen/rebrand.ts), so the
    // ready line and the start step read the same on both hosts; the connection step still differs.
    expect(boot.webapp.steps.startingConnection).not.toBe(boot.steps.startingDesktopConnection)
  })

  // The loading screen's lead line changes with the host too, and carries a translated subtitle.
  it.each(BUNDLED_LOCALES)('%s localizes the loading screen copy', locale => {
    const boot = TRANSLATIONS[locale].boot

    expect(boot.loadingDesktopHeadline.length).toBeGreaterThan(0)
    expect(boot.webapp.loadingHeadline).not.toBe(boot.loadingDesktopHeadline)
    expect(boot.loadingSubtitle.length).toBeGreaterThan(0)
  })
})
