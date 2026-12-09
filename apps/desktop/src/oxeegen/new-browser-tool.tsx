import type { TitlebarTool } from '@/app/shell/titlebar-controls'
import { TitlebarIcon } from '@/app/shell/titlebar-icon'
import { triggerHaptic } from '@/lib/haptics'
import { TITLEBAR_FIXED_TOOLS } from '@/store/titlebar-app-actions'

import { NEW_BROWSER_TAB_ACTION, newBrowserTab } from './browser'

/** Oxee Hermes: the classic titlebar's "New browser tab" button, first of the system tools. */
export function newBrowserTabTool(actionLabels: Record<string, string | undefined>): TitlebarTool {
  return {
    ...TITLEBAR_FIXED_TOOLS['new-browser'],
    actionId: NEW_BROWSER_TAB_ACTION,
    icon: <TitlebarIcon name="globe" />,
    id: 'new-browser',
    label: actionLabels[NEW_BROWSER_TAB_ACTION] ?? 'New browser tab',
    onSelect: () => {
      triggerHaptic('open')
      newBrowserTab()
    }
  }
}
