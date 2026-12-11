import { useStore } from '@nanostores/react'
import { Contrast } from 'lucide-react'

import { $widthClass } from '@/app/redesign/breakpoints'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { $globalNavEffectiveWidth, globalNavProgress } from '@/store/global-nav'
import { useTheme } from '@/themes/context'

/**
 * Oxee Hermes: the redesign rail foot's light/dark switch, in place of the free-tier sign-in row
 * (the theme toggle, Hermes-Desktop-Oxeegen-Customizations 06; the fork has no Nous free tier).
 * One standard nav row that flips the appearance mode, as the `appearance.toggleMode` keybind does,
 * with the half-filled contrast glyph (oxeegen.css fills its half-disc).
 */
export function PortalThemeToggle() {
  const { t } = useI18n()
  const { resolvedMode, setMode } = useTheme()
  const width = useStore($globalNavEffectiveWidth)
  const compact = useStore($widthClass) === 'compact'
  const collapsed = globalNavProgress(width) === 0 || compact
  const label = t.keybinds.actions['appearance.toggleMode'] ?? 'Toggle light / dark'

  return (
    <Tip disabled={!collapsed} label={label} placement="left-rail">
      <button
        aria-label={label}
        className="portal-nav-row"
        data-slot="global-nav-theme-toggle"
        onClick={() => setMode(resolvedMode === 'dark' ? 'light' : 'dark')}
        type="button"
      >
        <span aria-hidden className="portal-nav-row-icon portal-nav-theme-glyph">
          <Contrast className="size-4" />
        </span>
        <span className="portal-nav-row-label">{label}</span>
      </button>
    </Tip>
  )
}
