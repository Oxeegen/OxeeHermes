import type { ReactElement } from 'react'

import { ListRow } from '@/app/settings/primitives'

import { OXEEGEN_PINNED_SETTING_FIELDS } from './settings-policy'
import { useOxeegenStrings } from './strings'

/** A setting the managed scope fixes: its effective value as text, nothing to edit. */
export function OxeegenPinnedField({ schemaKey, value }: { schemaKey: string; value: unknown }): null | ReactElement {
  const s = useOxeegenStrings()
  const label = OXEEGEN_PINNED_SETTING_FIELDS.get(schemaKey)

  if (!label) {
    return null
  }

  return (
    <ListRow
      action={<span className="font-mono text-sm text-(--ui-text-secondary)">{String(value ?? '')}</span>}
      data-tour={`field-${schemaKey}`}
      title={s[label]}
    />
  )
}
