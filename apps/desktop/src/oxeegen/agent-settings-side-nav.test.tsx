// Harness from app/agent-settings/entry.test.tsx: the real agent page behind its lazy route.
import { host } from '@hermes/plugin-sdk'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { $apiRequestScope } from '@/api/client'
import { SettingsView } from '@/app/agent-settings/entry'
import { closeRoutineSheet, selectRoutine } from '@/app/routines/routines-store'
import { queryClient } from '@/lib/query-client'
import { $agentPlugins, $agentPluginsStatus } from '@/store/agent-plugins'
import type * as GatewayStore from '@/store/gateway'
import { requestGatewayForAgent } from '@/store/gateway'
import { $notifications } from '@/store/notifications'
import { $activeGatewayProfile, $profiles } from '@/store/profile'
import { $settingsScopeOverride } from '@/store/settings-scope'
import { $shellChoice } from '@/store/shell-variant'

const plugin = {
  description: '',
  key: 'image_gen/fal',
  name: 'Fal',
  source: 'user',
  status: 'enabled',
  version: '1',
  settings_schema: [{ description: '', key: 'region', label: 'Region', required: false, type: 'string', value: 'us' }]
}

const requestGateway = vi.fn(async (method: string, params?: Record<string, unknown>) => {
  if (method === 'plugins.manage') {
    return params?.action === 'list' ? { plugins: [plugin] } : { ok: true, plugin }
  }

  // The agent page counts connectors from the same list the Connectors page reads.
  if (method === 'connectors.list') {
    return { connectors: [] }
  }

  return {}
})

const screenPlugin = vi.hoisted(() => ({ tone: 'unknown' as string, open: vi.fn(), start: vi.fn() }))

vi.mock('@/plugins/hermes-bots/screen-open', async original => ({
  ...(await original<object>()),
  openBotScreen: screenPlugin.open,
  startBotScreen: screenPlugin.start
}))

vi.mock('@/app/chat/sidebar/simplified-bot-chat-row', async original => ({
  ...(await original<object>()),
  useBotModeLoaded: () => true
}))
vi.mock('@/plugins/hermes-bots/i18n', async original => (await import('@/test/bots-screen-mocks')).botsI18nMock(original))
vi.mock('@/plugins/hermes-bots/screen-portal', async original =>
  (await import('@/test/bots-screen-mocks')).screenPortalMock(original, screenPlugin)
)

vi.mock('@/app/gateway/hooks/use-gateway-request', () => ({
  useGatewayRequest: () => ({ requestGateway })
}))

vi.mock('@/store/gateway', async importOriginal => ({
  ...(await importOriginal<typeof GatewayStore>()),
  requestGatewayForAgent: vi.fn(
    async (_connectionId: string, _profile: string, method: string, params?: Record<string, unknown>) =>
      requestGateway(method, params)
  )
}))

vi.mock('@/components/chat/code-editor', () => ({
  CodeEditor: ({
    disabled,
    initialValue,
    onChange
  }: {
    disabled?: boolean
    initialValue: string
    onChange: (value: string) => void
  }) => (
    <textarea
      aria-label="Instructions editor"
      defaultValue={initialValue}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    />
  )
}))

interface Request {
  path: string
  connectionId?: string
  profile?: string
  method?: string
  body?: unknown
}

const api = vi.fn(async ({ path, method }: Request): Promise<unknown> => {
  const pathname = path.split('?')[0]

  if (pathname === '/api/skills' || pathname === '/api/tools/toolsets') {
    return []
  }

  if (pathname === '/api/cron/jobs') {
    return method === 'POST' ? { id: 'saved', enabled: true } : []
  }

  if (pathname === '/api/messaging/platforms') {
    return { platforms: [] }
  }

  if (pathname === '/api/profiles/sessions') {
    return { sessions: [], total: 0, limit: 5, offset: 0 }
  }

  if (pathname.endsWith('/soul')) {
    return { content: 'Owner instructions' }
  }

  if (pathname === '/api/profiles') {
    return {
      current: 'default',
      profiles: [
        {
          name: 'default',
          is_default: true,
          path: '/test/hermes',
          has_env: false,
          model: null,
          provider: null,
          skill_count: 0
        }
      ]
    }
  }

  if (pathname === '/api/providers/oauth') {
    return { providers: [], connections: [] }
  }

  if (pathname === '/api/providers/custom-endpoints') {
    return { endpoints: [] }
  }

  return {}
})

const defaultApi = api.getMockImplementation()!

const originalDesktop = window.hermesDesktop

// Exercise the real lazy-route boundary after mocks are initialized, before the
// interaction clock starts; a static import would bypass that loading boundary.
beforeAll(async () => {
  HTMLElement.prototype.scrollIntoView ??= () => undefined
  await import('@/app/agent-settings/index')
}, 60_000)

beforeEach(() => {
  screenPlugin.tone = 'unknown'
  screenPlugin.open.mockReset()
  screenPlugin.start.mockReset()
  vi.spyOn(host, 'profileRoutes').mockResolvedValue([])
  closed.mockReset()
  $notifications.set([])
  queryClient.clear()
  api.mockClear()
  api.mockImplementation(defaultApi)
  requestGateway.mockClear()
  vi.mocked(requestGatewayForAgent).mockClear()
  window.hermesDesktop = { api } as unknown as typeof window.hermesDesktop
  $profiles.set([])
  $activeGatewayProfile.set('default')
  $apiRequestScope.set({ connectionId: 'beta', profile: 'default' })
  $agentPlugins.set([])
  $agentPluginsStatus.set('idle')
  $shellChoice.set(true)
})
afterEach(() => {
  cleanup()
  queryClient.clear()
  window.hermesDesktop = originalDesktop
  $apiRequestScope.set({ profile: null, connectionId: null })
  $settingsScopeOverride.set(null)
  $shellChoice.set(false)
  closeRoutineSheet()
  selectRoutine(null)
})

function LocationProbe() {
  const location = useLocation()

  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>
}

const closed = vi.fn()

function mount(path: string) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <SettingsView onClose={closed} />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>
  )
}


const sideNav = () => globalThis.document.querySelector<HTMLElement>('.oxee-settings-split-agent .agent-settings-navigation')

it('keeps the agent settings menu on the left of an agent page, the open page marked, and crosses to another', async () => {
  mount('/settings?agentProfile=default&connection=beta&panel=settings&tab=agent:instructions')
  await screen.findByRole('textbox', { name: 'Instructions editor' })
  const nav = sideNav()!

  expect(within(nav).getByRole('button', { current: 'page' }).textContent).toBe('Instructions')

  fireEvent.click(within(nav).getByRole('button', { name: 'General' }))

  await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('tab=agent%3Ageneral'))
  await waitFor(() => expect(within(sideNav()!).getByRole('button', { current: 'page' }).textContent).toBe('General'))
})

it('opens a sheet section from the menu as its page, not as a sheet over the Overview', async () => {
  mount('/settings?agentProfile=default&connection=beta&panel=settings&tab=agent:general')
  await waitFor(() => expect(sideNav()).toBeTruthy())

  fireEvent.click(within(sideNav()!).getByRole('button', { name: 'Model' }))

  await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('full=1'))
  expect(sideNav()).toBeTruthy()
})

it('leaves the agent Overview as the one list, with no menu beside it', async () => {
  mount('/settings?agentProfile=default&connection=beta')
  await screen.findByRole('heading', { name: 'Who it is' })

  expect(sideNav()).toBeNull()
})
