import { describe, expect, it } from 'vitest'

import { BUNDLED_LOCALES, TRANSLATIONS } from '@/i18n/catalog'
import { bootLoadingHeadline } from '@/lib/boot-copy'

describe('loading screen headline', () => {
  it('names Oxee Hermes in every bundled language', () => {
    expect(bootLoadingHeadline(TRANSLATIONS.en)).toBe('Loading Oxee Hermes...')

    for (const locale of BUNDLED_LOCALES) {
      expect(TRANSLATIONS[locale].boot.loadingDesktopHeadline).toContain('Oxee Hermes')
    }
  })

  it('reads "Il s’ouvre" in French, after the product name', () => {
    expect(TRANSLATIONS.fr.boot.loadingSubtitle).toBe('Il s’ouvre ici dès que votre agent est prêt. Cela peut prendre un moment.')
  })
})
