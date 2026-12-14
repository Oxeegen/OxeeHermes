import { defaultTranslucencyValues } from '@hermes/shared/translucency'
/**
 * Oxeegen fork contract — the behaviour every Oxeegen-specific surface must keep
 * after an upstream merge. A failure here means a merge dropped or bent an
 * Oxeegen hook (see oxeegen/README.md, "Hooks dans les fichiers upstream").
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { enumOptionsFor, voiceFieldVisible } from '@/app/settings/helpers'
import { settingsSubpages } from '@/app/settings/subpages'
import { BrandMark } from '@/components/brand-mark'
import { Intro } from '@/components/chat/intro'
import { DesktopOnboardingOverlay } from '@/components/onboarding'
import { TRANSLATIONS } from '@/i18n'
import { registerAppLocale, resolveTranslations, unregisterAppLocaleSource } from '@/i18n/registry'
import { keybindAction } from '@/lib/keybinds/actions'
import { $desktopOnboarding, type DesktopOnboardingState, type OnboardingContext } from '@/store/onboarding'
import { markOnboardingDecided } from '@/store/onboarding-presence'
import { $reasoningCollapsedByDefault, $showReasoning, setShowReasoningFromConfig } from '@/store/reasoning-disclosure'
import { TITLEBAR_FIXED_TOOLS, titlebarAppActionsClusterCounts } from '@/store/titlebar-app-actions'
import { BUILTIN_THEMES, DEFAULT_SKIN_NAME } from '@/themes/presets'

import { OxeeTitlebarBrand } from './brand'
import { NEW_BROWSER_TAB_ACTION } from './browser'
import { OXEEGEN, OXEEGEN_REGIONS } from './config'
import { saveOxeegenConnection } from './connection'

const hermesApi = vi.hoisted(() => ({
  config: {} as Record<string, unknown>,
  env: {} as Record<string, string>,
  getEnvVars: vi.fn(async () => ({})),
  getHermesConfig: vi.fn(async () => hermesApi.config),
  getHermesConfigRecord: vi.fn(async () => hermesApi.config),
  revealEnvVar: vi.fn(),
  saveHermesConfig: vi.fn(async () => ({ ok: true })),
  setEnvVar: vi.fn()
}))

vi.mock('@/hermes', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getEnvVars: hermesApi.getEnvVars,
  getHermesConfig: hermesApi.getHermesConfig,
  getHermesConfigRecord: hermesApi.getHermesConfigRecord,
  revealEnvVar: hermesApi.revealEnvVar,
  saveHermesConfig: hermesApi.saveHermesConfig,
  setEnvVar: hermesApi.setEnvVar
}))

// Same word rule as ./rebrand.ts: the capitalised name in prose, not inside an identifier.
const BARE_PRODUCT_NAME = /(?<![_/\\.\w])(?<!Oxee )Hermes\b(?![-_/\\]|\.\w)/

function strings(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') {
    return [[path, value]]
  }

  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => strings(child, path ? `${path}.${key}` : key))
  }

  return []
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('product name', () => {
  it.each(Object.keys(TRANSLATIONS))('the bundled %s catalog never shows the bare upstream name', locale => {
    const offenders = strings(TRANSLATIONS[locale as keyof typeof TRANSLATIONS]).filter(([, text]) =>
      BARE_PRODUCT_NAME.test(text)
    )

    expect(offenders).toEqual([])
  })

  it('rewrites language packs registered at runtime (plugins, backend)', () => {
    registerAppLocale('en', { translations: { 'common.save': 'Save to Hermes' } }, 'plugin:oxeegen-test')

    try {
      expect(resolveTranslations('en').common.save).toBe('Save to Oxee Hermes')
    } finally {
      unregisterAppLocaleSource('plugin:oxeegen-test')
    }
  })
})

describe('brand', () => {
  it('ships the Oxeegen theme as the default', () => {
    expect(DEFAULT_SKIN_NAME).toBe('oxeegen')
    expect(Object.keys(BUILTIN_THEMES)[0]).toBe('oxeegen')
    expect(BUILTIN_THEMES.oxeegen.colors.primary).toBe('#5e4af5')
    expect(BUILTIN_THEMES.oxeegen.typography?.fontSans).toMatch(/^Geist,/)
  })

  it('shows the Oxeegen icon as the in-app brand mark', () => {
    const { container } = render(<BrandMark />)

    expect(container.querySelector('img')?.getAttribute('src')).toMatch(/oxeegen-icon(-dark)?\.png$/)
  })

  it('shows the wordmark over an open sidebar, and moves it upright into the collapsed rail', async () => {
    const { OxeeRailWordmark } = await import('./brand')
    const open = render(<OxeeTitlebarBrand sidebarOpen />)

    expect(open.container.querySelector('img')?.getAttribute('src')).toMatch(/oxee-hermes-wordmark(-dark)?\.svg$/)
    open.unmount()

    const collapsed = render(<OxeeTitlebarBrand sidebarOpen={false} />)

    expect(collapsed.container.innerHTML).toBe('')
    collapsed.unmount()

    const rail = render(<OxeeRailWordmark />)
    const img = rail.container.querySelector('[data-oxee-brand="rail"] img')

    expect(img?.getAttribute('src')).toMatch(/oxee-hermes-wordmark(-dark)?\.svg$/)
    expect(img?.className).toContain('rotate-90')
  })

  it('heads About > Version and updates with the wordmark, the name kept for screen readers', async () => {
    const { VersionHero } = await import('@/components/update-status')

    const { container } = render(<VersionHero version={null} />)

    expect(container.querySelector('img[data-oxee-brand="version"]')?.getAttribute('alt')).toBe('Oxee Hermes')
    expect(screen.getByRole('heading', { name: 'Oxee Hermes' }).closest('.sr-only')).toBeTruthy()
  })

  it('greets an empty chat with the wordmark', () => {
    const { container } = render(<Intro />)

    expect(container.querySelector('[data-oxee-brand="intro"]')?.getAttribute('src')).toMatch(
      /oxee-hermes-wordmark(-dark)?\.svg$/
    )
  })
})

describe('onboarding', () => {
  beforeEach(() => markOnboardingDecided())

  it('asks for the Oxeegen region and key, and offers no other provider', () => {
    $desktopOnboarding.set({
      configured: false,
      flow: { status: 'idle' },
      mode: 'oauth',
      providers: [],
      reason: null,
      requested: true,
      firstRunSkipped: false,
      manual: false,
      localEndpoint: false,
      freeTierReady: false
    } satisfies DesktopOnboardingState)

    render(
      <DesktopOnboardingOverlay
        enabled
        profile="default"
        requestGateway={(() => new Promise(() => {})) as OnboardingContext['requestGateway']}
      />
    )

    expect(screen.getByText('Connect to Oxeegen')).toBeTruthy()

    for (const region of OXEEGEN_REGIONS) {
      expect(screen.getByText(region.label)).toBeTruthy()
    }

    expect(document.body.textContent).not.toMatch(/OpenRouter|Nous Portal|free tier|Anthropic|OpenAI/i)
  })
})

describe('region and keys', () => {
  const [eu, us] = OXEEGEN_REGIONS
  const requestGateway = vi.fn(async () => undefined) as unknown as OnboardingContext['requestGateway']

  beforeEach(() => {
    hermesApi.setEnvVar.mockResolvedValue({ ok: true })
    hermesApi.revealEnvVar.mockImplementation(async (key: string) => ({ key, value: hermesApi.env[key] ?? '' }))
  })

  const written = () => Object.fromEntries(hermesApi.setEnvVar.mock.calls.map(([key, value]) => [key, value]))

  it('stores the region id, that region key, and the derived active pair, TTS model and voice', async () => {
    await saveOxeegenConnection({ apiKey: 'sk-us', region: us.id }, requestGateway)

    expect(written()).toEqual({
      [us.apiKeyEnv]: 'sk-us',
      [OXEEGEN.regionEnv]: us.id,
      [OXEEGEN.baseUrlEnv]: us.baseUrl,
      [OXEEGEN.apiKeyEnv]: 'sk-us',
      [OXEEGEN.ttsModelEnv]: 'voxee-tts-mini',
      [OXEEGEN.ttsVoiceEnv]: 'af_heart'
    })
    expect(requestGateway).toHaveBeenCalledWith('reload.env')
  })

  it("drops a voice of the other region, keeps one of the target region's", async () => {
    hermesApi.config = { tts: { openai: { voice: 'fr_theo' } } }
    await saveOxeegenConnection({ apiKey: 'sk-us', region: us.id }, requestGateway)
    expect(hermesApi.saveHermesConfig).toHaveBeenCalledWith({}, undefined, { unset: [['tts', 'openai', 'voice']] })

    hermesApi.saveHermesConfig.mockClear()
    await saveOxeegenConnection({ region: eu.id }, requestGateway)
    expect(hermesApi.saveHermesConfig).not.toHaveBeenCalled()
    hermesApi.config = {}
  })

  it('asks for a fresh readiness check once the key is in, so the status chip drops the pre-key error', async () => {
    const { $setupReadyTick } = await import('@/store/live-sync')
    const before = $setupReadyTick.get()

    await saveOxeegenConnection({ apiKey: 'sk-us', region: us.id }, requestGateway)

    expect($setupReadyTick.get()).toBe(before + 1)
  })

  it('switching region activates that region own saved key, never the other one', async () => {
    hermesApi.env = { [eu.apiKeyEnv]: 'sk-eu', [us.apiKeyEnv]: 'sk-us' }

    await saveOxeegenConnection({ region: eu.id }, requestGateway)

    expect(written()[OXEEGEN.apiKeyEnv]).toBe('sk-eu')
    expect(written()[OXEEGEN.baseUrlEnv]).toBe(eu.baseUrl)
    expect(hermesApi.revealEnvVar).toHaveBeenCalledWith(eu.apiKeyEnv, undefined)
    expect(hermesApi.revealEnvVar).not.toHaveBeenCalledWith(us.apiKeyEnv, undefined)
  })
})

describe('voice', () => {
  it.each(['stt.provider', 'tts.provider'])('%s only offers the Oxeegen-routed provider', key => {
    expect(enumOptionsFor(key, 'openai', {})).toEqual(['openai'])
  })

  it('offers no direct-to-OpenAI live voice mode', () => {
    expect(enumOptionsFor('voice.voice_chat_mode', 'chained', {})).toEqual(['chained'])
  })

  it('offers no voice chat engine picker by the voice button: voice is always chained', async () => {
    const { StartVoiceButton } = await import('@/app/chat/composer/start-voice-button')
    const { $voiceLiveStatus } = await import('@/store/voice-live')

    $voiceLiveStatus.set({ mode: 'chained' } as never)
    render(<StartVoiceButton disabled={false} label="Start voice conversation" onStart={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Start voice conversation' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Voice chat engine' })).toBeNull()
    $voiceLiveStatus.set(null)
  })

  it('has no Voice conversation page: the wiring is chained, nothing to choose', () => {
    expect(settingsSubpages('config:voice').map(page => page.id)).toEqual(['transcription', 'speech'])
  })

  it('keeps the transcript echo, the language and the pinned model on Speech recognition', () => {
    const config = { stt: { enabled: true, provider: 'openai', openai: { model: 'voxee-stt' } } }

    const visible = [
      'stt.enabled',
      'stt.echo_transcripts',
      'stt.language',
      'stt.provider',
      'stt.streaming',
      'stt.openai.model',
      'stt.openai.streaming_model'
    ].filter(key => voiceFieldVisible(key, config))

    expect(visible).toEqual(['stt.echo_transcripts', 'stt.language', 'stt.openai.model'])
  })

  it('offers the system language first, then languages by their names in the UI language', async () => {
    const { useSttLanguageLabels } = await import('./stt-language')
    let labels: Record<string, string> = {}

    function Probe() {
      labels = useSttLanguageLabels()

      return null
    }

    render(<Probe />)

    expect(enumOptionsFor('stt.language', 'system', {})?.[0]).toBe('system')
    expect(labels.system).toBe('System language')
    expect(labels.fr).toBe('French')
  })

  it('keeps read-aloud, the pinned TTS model and the voice on Speech', () => {
    const config = { tts: { provider: 'openai', openai: { model: 'voxee-tts-pro', voice: 'fr_chloe' } } }

    const visible = ['tts.provider', 'voice.auto_tts', 'tts.openai.model', 'tts.openai.voice', 'tts.edge.voice'].filter(
      key => voiceFieldVisible(key, config)
    )

    expect(visible).toEqual(['voice.auto_tts', 'tts.openai.model', 'tts.openai.voice'])
  })

  it("offers the active region's voices, women then men, defaulting to the region's voice", async () => {
    const { OxeegenVoiceField } = await import('./voice-field')
    const { oxeegenRegion } = await import('./config')
    const eu = oxeegenRegion('eu').voice
    const us = oxeegenRegion('us').voice

    expect(eu.ttsVoices.filter(voice => voice.gender === 'female')).toHaveLength(18)
    expect(eu.ttsVoices.filter(voice => voice.gender === 'male')).toHaveLength(17)
    expect(new Set(eu.ttsVoices.map(voice => voice.id)).size).toBe(eu.ttsVoices.length)
    expect([eu.ttsModel, eu.ttsVoice]).toEqual(['voxee-tts-pro', 'fr_chloe'])
    expect([us.ttsModel, us.ttsVoice]).toEqual(['voxee-tts-mini', 'af_heart'])

    render(<OxeegenVoiceField onChange={vi.fn()} ttsModel="voxee-tts-pro" value="" />)
    expect(screen.getByRole('combobox', { name: 'Voice' }).textContent).toContain('Chloé')
    cleanup()

    render(<OxeegenVoiceField onChange={vi.fn()} ttsModel="voxee-tts-pro" value="fr_theo" />)
    expect(screen.getByRole('combobox', { name: 'Voice' }).textContent).toContain('Théo')
    cleanup()

    // A French voice kept from before a switch to the US region is not a US voice.
    render(<OxeegenVoiceField onChange={vi.fn()} ttsModel="voxee-tts-mini" value="fr_theo" />)
    expect(screen.getByRole('combobox', { name: 'Voice' }).textContent).toContain('Heart')
  })

  it('shows the effective speech models, with no editor', async () => {
    const { OxeegenPinnedField } = await import('./pinned-field')

    render(<OxeegenPinnedField schemaKey="tts.openai.model" value="voxee-tts-mini" />)

    expect(screen.getByText('Oxeegen TTS model')).toBeTruthy()
    expect(screen.getByText('voxee-tts-mini')).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})

describe('new browser tab', () => {
  it('is a bound action with an English label', () => {
    expect(keybindAction(NEW_BROWSER_TAB_ACTION)?.defaults).toEqual(['mod+alt+l'])
    expect(TRANSLATIONS.en.keybinds.actions[NEW_BROWSER_TAB_ACTION]).toBe('New browser tab')
  })

  it('has a fixed titlebar button whose width is reserved, Simple mode included', () => {
    expect(TITLEBAR_FIXED_TOOLS).toHaveProperty('new-browser')
    expect(titlebarAppActionsClusterCounts('right', 0, 0, 'simple').right).toBe(3)
  })

  it('the titlebar button opens a blank browser tab', async () => {
    const preview = await import('@/store/preview')
    const spy = vi.spyOn(preview, 'newBrowserTab')
    const { newBrowserTab } = await import('./browser')

    expect(newBrowserTab).toBe(preview.newBrowserTab)
    spy.mockRestore()
  })
})

describe('onboarding form', () => {
  it('requires the selected region key before connecting', async () => {
    const { OxeegenConnectionForm } = await import('./connection-form')

    hermesApi.env = {}
    render(<OxeegenConnectionForm requestGateway={vi.fn() as unknown as OnboardingContext['requestGateway']} />)

    const connect = await screen.findByRole('button', { name: 'Save' })

    await waitFor(() => expect((connect as HTMLButtonElement).disabled).toBe(true))
    fireEvent.change(screen.getByPlaceholderText('sk-…'), { target: { value: 'sk-test' } })
    expect((connect as HTMLButtonElement).disabled).toBe(false)
  })

  it('a region and key set by the administrator are shown, not editable, and never the key', async () => {
    const { OxeegenConnectionForm } = await import('./connection-form')
    const onSaved = vi.fn()

    hermesApi.env = {}
    hermesApi.config = { oxeegen: { managed_region: 'us' } }

    try {
      render(
        <OxeegenConnectionForm
          intro="Choose your region and enter your key."
          onSaved={onSaved}
          requestGateway={vi.fn() as unknown as OnboardingContext['requestGateway']}
        />
      )

      expect(await screen.findByText('Set by your administrator')).toBeTruthy()
      expect(screen.queryByText('Choose your region and enter your key.')).toBeNull()
      expect(screen.getByText('United States')).toBeTruthy()
      expect(screen.queryByPlaceholderText('sk-…')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
      expect(onSaved).toHaveBeenCalled()
      expect(hermesApi.setEnvVar).not.toHaveBeenCalled()
      expect(hermesApi.revealEnvVar).not.toHaveBeenCalled()
    } finally {
      hermesApi.config = {}
    }
  })

  it('links to the API key page only when oxeegen.json names one', async () => {
    const { OxeegenConnectionForm } = await import('./connection-form')
    const config = OXEEGEN as { signupUrl: string }
    const saved = config.signupUrl
    const requestGateway = vi.fn() as unknown as OnboardingContext['requestGateway']

    hermesApi.env = {}

    try {
      config.signupUrl = ''
      render(<OxeegenConnectionForm requestGateway={requestGateway} />)
      await screen.findByRole('button', { name: 'Save' })
      expect(screen.queryByText('Get an API key')).toBeNull()
      cleanup()

      config.signupUrl = 'https://keys.example.test'
      render(<OxeegenConnectionForm requestGateway={requestGateway} />)
      expect((await screen.findByRole('link', { name: 'Get an API key' })).getAttribute('href')).toBe(
        'https://keys.example.test'
      )
    } finally {
      config.signupUrl = saved
    }
  })
})

describe('display defaults', () => {
  it('starts with an opaque window, on every platform and appearance', () => {
    for (const isWindows of [true, false]) {
      for (const appearance of ['light', 'dark'] as const) {
        expect(defaultTranslucencyValues(appearance, isWindows).intensity, `${appearance} ${isWindows}`).toBe(0)
      }
    }
  })

  it('keeps reasoning collapsed by default in Advanced mode too', () => {
    expect($reasoningCollapsedByDefault.get()).toBe(true)
  })

  it('never checks a backend for updates: a remote one would update from Nous Research', async () => {
    const { OXEEGEN_REMOTE_BACKEND_UPDATES } = await import('./settings-policy')
    const { checkBackendUpdates } = await import('@/store/updates')

    expect(OXEEGEN_REMOTE_BACKEND_UPDATES).toBe(false)
    await expect(checkBackendUpdates({ force: true })).resolves.toBeNull()
  })

  it('hides reasoning blocks unless display.show_reasoning turns them on', () => {
    expect($showReasoning.get()).toBe(false)
    setShowReasoningFromConfig(undefined)
    expect($showReasoning.get()).toBe(false)
    setShowReasoningFromConfig(true)
    expect($showReasoning.get()).toBe(true)
    setShowReasoningFromConfig(undefined)
  })
})
