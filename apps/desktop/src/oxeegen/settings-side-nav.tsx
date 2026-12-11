import '@/app/agent-settings/settings-editor.css'

import type { ReactNode } from 'react'

import { useSettingsHomeSections } from '@/app/settings/settings-home'

import { useOxeegenStrings } from './strings'

/** Home row ids whose Settings view id differs (the rest are the view id itself). */
const ROW_VIEW: Record<string, string> = { advanced: 'config:advanced', appearance: 'config:appearance' }

/**
 * Oxee Hermes: the redesign's Settings pages keep the list of Settings destinations on their left, as
 * the agent Settings tab does (upstream shows the list only on the home, so a page had no way across).
 * Same rows and order as the home (useSettingsHomeSections), drawn with the agent tab's sub-nav.
 */
export function SettingsSideNav({ activeView }: { activeView: string }) {
  const sections = useSettingsHomeSections()
  const label = useOxeegenStrings().settingsSideNav

  return (
    <nav aria-label={label} className="agent-settings-navigation oxee-settings-side-nav" data-slot="settings-side-nav">
      {sections.map(section => (
        <div className="agent-settings-nav-group" key={section.id}>
          <h2>{section.title}</h2>
          {section.rows.map(row => (
            <button
              aria-current={(ROW_VIEW[row.id] ?? row.id) === activeView ? 'page' : undefined}
              key={row.id}
              onClick={row.onSelect}
              type="button"
            >
              <span>{row.label}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}

/** A Settings page beside its side menu; the home (and the classic shell) stay as they were. */
export function SettingsPageWithSideNav({
  activeView,
  children,
  show
}: {
  activeView: string
  children: ReactNode
  show: boolean
}) {
  if (!show) {
    return <>{children}</>
  }

  return (
    <div className="oxee-settings-split" data-slot="settings-split">
      <SettingsSideNav activeView={activeView} />
      <div className="oxee-settings-split-page">{children}</div>
    </div>
  )
}
