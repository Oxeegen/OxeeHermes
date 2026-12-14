import type { BundledLocale, Translations } from '@/i18n/types'

/** The loading screen's lead line names the product, not "the desktop app". */
export const OXEEGEN_BOOT_HEADLINE: Readonly<Record<BundledLocale, string>> = {
  ar: 'جارٍ تحميل Oxee Hermes...',
  de: 'Oxee Hermes wird geladen…',
  en: 'Loading Oxee Hermes...',
  es: 'Cargando Oxee Hermes…',
  fr: 'Chargement d’Oxee Hermes…',
  ja: 'Oxee Hermes を読み込み中…',
  ru: 'Загрузка Oxee Hermes…',
  zh: '正在加载 Oxee Hermes…',
  'zh-hant': '正在載入 Oxee Hermes…'
}

export function withOxeegenBootHeadline(
  catalogs: Record<BundledLocale, Translations>
): Record<BundledLocale, Translations> {
  return Object.fromEntries(
    Object.entries(catalogs).map(([locale, t]) => [
      locale,
      { ...t, boot: { ...t.boot, loadingDesktopHeadline: OXEEGEN_BOOT_HEADLINE[locale as BundledLocale] } }
    ])
  ) as Record<BundledLocale, Translations>
}
