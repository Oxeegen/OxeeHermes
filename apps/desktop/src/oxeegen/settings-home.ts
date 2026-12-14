import { Brain, KeyRound } from '@/lib/icons'

import { isVisibleSettingsView, OXEEGEN_SETTINGS_VIEW } from './settings-policy'
import { oxeegenStrings } from './strings'

interface HomeSectionLike<Row extends { id: string }> {
  description: string
  id: string
  rows: Row[]
  title: string
}

const MODELS_VIEW = 'config:model'

/**
 * Oxee Hermes on the redesign's Settings home: the Oxeegen page (region and API key) heads the list,
 * the Models page (main model, fallbacks, reasoning, auxiliary models, subagents, Mixture of Agents)
 * follows Providers again, as the classic Settings listed it, and the destinations the fork hides
 * (Account & Plan…) leave it, with any section they empty.
 */
export function oxeegenSettingsHome<Row extends { id: string }, Section extends HomeSectionLike<Row>>(
  sections: Section[],
  locale: string,
  openTab: (tab: string) => void
): HomeSectionLike<Row | OxeegenHomeRow>[] {
  const s = oxeegenStrings(locale)

  const oxeegen: HomeSectionLike<OxeegenHomeRow> = {
    description: '',
    id: OXEEGEN_SETTINGS_VIEW,
    rows: [
      {
        description: s.intro,
        icon: KeyRound,
        id: OXEEGEN_SETTINGS_VIEW,
        label: s.navLabel,
        onSelect: () => openTab(OXEEGEN_SETTINGS_VIEW)
      }
    ],
    title: s.navLabel
  }

  const models: OxeegenHomeRow = {
    description: s.modelsRow,
    icon: Brain,
    id: MODELS_VIEW,
    label: s.modelsLabel,
    onSelect: () => openTab(MODELS_VIEW)
  }

  const shown = sections
    .map(section => ({
      ...section,
      rows: section.rows
        .filter(row => isVisibleSettingsView(row.id))
        .flatMap((row): Array<OxeegenHomeRow | Row> => (row.id === 'providers' ? [row, models] : [row]))
    }))
    .filter(section => section.rows.length > 0)

  return [oxeegen, ...shown]
}

export interface OxeegenHomeRow {
  description: string
  icon: typeof KeyRound
  id: typeof MODELS_VIEW | typeof OXEEGEN_SETTINGS_VIEW
  label: string
  onSelect: () => void
}
