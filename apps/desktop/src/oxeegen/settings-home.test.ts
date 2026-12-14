import { expect, it, vi } from 'vitest'

import { oxeegenSettingsHome } from './settings-home'

const row = (id: string) => ({ description: '', icon: () => null, id, label: id, onSelect: () => undefined })

it('heads the redesign Settings home with the Oxeegen page and drops what the fork hides', () => {
  const openTab = vi.fn()

  type Row = ReturnType<typeof row>
  const sections = oxeegenSettingsHome<Row, { description: string; id: string; rows: Row[]; title: string }>(
    [
      { description: '', id: 'account', rows: [row('billing'), row('usage')], title: 'Account' },
      { description: '', id: 'web', rows: [row('web-access')], title: 'Web' },
      { description: '', id: 'help', rows: [row('about')], title: 'Help' }
    ],
    'fr',
    openTab
  )

  expect(sections.map(section => section.rows.map(r => r.id))).toEqual([['oxeegen'], ['usage'], ['about']])
  expect(sections[0]?.rows[0]?.label).toBe('Oxeegen')

  sections[0]?.rows[0]?.onSelect()
  expect(openTab).toHaveBeenCalledWith('oxeegen')
})

it('lists the Models page again, right after Providers', () => {
  const openTab = vi.fn()

  type Row = ReturnType<typeof row>
  const sections = oxeegenSettingsHome<Row, { description: string; id: string; rows: Row[]; title: string }>(
    [{ description: '', id: 'models', rows: [row('providers')], title: 'Models' }],
    'en',
    openTab
  )

  const models = sections[1]?.rows
  expect(models?.map(r => r.id)).toEqual(['providers', 'config:model'])
  expect(models?.[1]?.label).toBe('Model')

  models?.[1]?.onSelect()
  expect(openTab).toHaveBeenCalledWith('config:model')
})
