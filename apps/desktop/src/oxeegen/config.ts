/**
 * Oxeegen endpoints and models, read from the single source the backend plugin
 * and the managed-config generator share (plugins/model-providers/oxeegen).
 */
import raw from '../../../../plugins/model-providers/oxeegen/oxeegen.json'

export type OxeegenRegionId = keyof typeof raw.regions

export interface OxeegenVoice {
  id: string
  name: string
  gender: 'female' | 'male'
}

/** Each region runs its own text-to-speech model, with its own voices. */
export interface OxeegenRegionVoice {
  ttsModel: string
  /** The default; the user picks another among `ttsVoices`, nothing pins it. */
  ttsVoice: string
  ttsVoices: readonly OxeegenVoice[]
}

export interface OxeegenRegion {
  /** Each region has its own key; a key is valid in its region only. */
  apiKeyEnv: string
  baseUrl: string
  id: OxeegenRegionId
  label: string
  voice: OxeegenRegionVoice
}

export const OXEEGEN = {
  /** The ACTIVE key / endpoint the runtime reads, derived from the stored region. */
  apiKeyEnv: raw.api_key_env,
  baseUrlEnv: raw.base_url_env,
  /** What the user chose, stored in .env. */
  regionEnv: raw.region_env,
  defaultRegion: raw.default_region as OxeegenRegionId,
  mainModel: raw.models.main,
  provider: raw.provider,
  sttModel: raw.voice.stt_model,
  /** The ACTIVE region's TTS model and default voice, derived like the endpoint. */
  ttsModelEnv: raw.voice.tts_model_env,
  ttsVoiceEnv: raw.voice.tts_voice_env,
  signupUrl: raw.signup_url,
  desktopPluginsEnabled: raw.desktop_plugins_enabled
} as const

export const OXEEGEN_REGIONS: readonly OxeegenRegion[] = (Object.keys(raw.regions) as OxeegenRegionId[]).map(id => ({
  apiKeyEnv: raw.regions[id].api_key_env,
  baseUrl: raw.regions[id].base_url,
  id,
  label: raw.regions[id].label,
  voice: {
    ttsModel: raw.regions[id].voice.tts_model,
    ttsVoice: raw.regions[id].voice.tts_voice,
    ttsVoices: raw.regions[id].voice.tts_voices as OxeegenVoice[]
  }
}))

/** The stored region id when it names a known region, else null. */
export function parseRegion(value: null | string | undefined): null | OxeegenRegionId {
  const id = (value ?? '').trim().toLowerCase()

  return OXEEGEN_REGIONS.some(region => region.id === id) ? (id as OxeegenRegionId) : null
}

export function oxeegenRegion(id: OxeegenRegionId): OxeegenRegion {
  return OXEEGEN_REGIONS.find(region => region.id === id)!
}

/** The region whose TTS model the effective config runs (the managed scope derives it from the
 *  stored region), else the default region. */
export function oxeegenVoiceRegion(ttsModel: unknown): OxeegenRegion {
  return OXEEGEN_REGIONS.find(region => region.voice.ttsModel === ttsModel) ?? oxeegenRegion(OXEEGEN.defaultRegion)
}
