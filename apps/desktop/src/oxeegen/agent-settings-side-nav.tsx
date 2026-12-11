import type { ReactNode } from 'react'
import { useLocation } from 'react-router'

import type { AgentRouteOwner } from '@/app/agent-settings/data'
import { AgentSettingsNavigation, useAgentSettingsLabels } from '@/app/agent-settings/settings-editor'
import {
  agentSettingsFullHref,
  agentSettingsHref,
  type AgentSettingsSection,
  resolveAgentSettingsSection
} from '@/app/agent-settings/settings-routes'

import { useOxeegenStrings } from './strings'

/** Sections whose plain link opens a one-row sheet over the agent's Overview: from the menu, their page. */
const SHEET_SECTIONS = new Set<AgentSettingsSection>(['chat', 'model', 'safety'])

/**
 * Oxee Hermes: an agent's settings pages keep the agent's settings menu on their left (upstream's
 * agent Settings tab menu, which the v1 agent page dropped for its Overview list), as every global
 * Settings page does (settings-side-nav.tsx). The Overview itself stays the one list.
 */
export function AgentPageWithSideNav({
  children,
  go,
  owner
}: {
  children: ReactNode
  /** The agent page's guarded navigation (it asks before leaving unsaved instructions). */
  go: (target: string) => void
  owner: AgentRouteOwner
}) {
  const { search } = useLocation()
  const labels = useAgentSettingsLabels()
  const label = useOxeegenStrings().settingsSideNav
  const section = resolveAgentSettingsSection(new URLSearchParams(search))

  const open = (next: AgentSettingsSection) =>
    go(SHEET_SECTIONS.has(next) ? agentSettingsFullHref(owner, next) : agentSettingsHref(owner, next))

  return (
    <div className="oxee-settings-split oxee-settings-split-agent" data-slot="agent-settings-split">
      <AgentSettingsNavigation ariaLabel={label} labels={labels} onOpen={open} section={section} />
      <div className="oxee-settings-split-page">{children}</div>
    </div>
  )
}
