import { atom } from 'nanostores'

import { persistString, storedString } from '@/lib/storage'
import { OXEEGEN_DEFAULT_CHAT_TEXT_SCALE } from '@/oxeegen/appearance-defaults'

const KEY = 'hermes.desktop.chat-text-scale.v1'
// The redesign draws its Figma sizes at this preset.
const FIGMA_CHAT_TEXT_SCALE = 110
// Oxee Hermes: the baseline reads at 100%, a step under the Figma sizes (oxeegen/appearance-defaults.ts).
const DEFAULT_CHAT_TEXT_SCALE = OXEEGEN_DEFAULT_CHAT_TEXT_SCALE

export const CHAT_TEXT_SCALE_PRESETS = [90, 100, 110, 125, 150, 175] as const
export type ChatTextScale = (typeof CHAT_TEXT_SCALE_PRESETS)[number]

function normalizeChatTextScale(value: unknown): ChatTextScale {
  return CHAT_TEXT_SCALE_PRESETS.find(preset => preset === Number(value)) ?? DEFAULT_CHAT_TEXT_SCALE
}

export const $chatTextScale = atom<ChatTextScale>(normalizeChatTextScale(storedString(KEY)))

export function setChatTextScale(value: number): void {
  $chatTextScale.set(normalizeChatTextScale(value))
}

// Desktop-local presentation, independent of the window zoom and active profile.
if (typeof window !== 'undefined') {
  $chatTextScale.subscribe(value => {
    document.documentElement.style.setProperty('--chat-text-scale', String(value / 100))
    // Relative to the Default preset: the redesign draws its Figma sizes at Default.
    document.documentElement.style.setProperty('--chat-text-scale-relative', String(value / FIGMA_CHAT_TEXT_SCALE))
    persistString(KEY, value === DEFAULT_CHAT_TEXT_SCALE ? null : String(value))
  })
}
