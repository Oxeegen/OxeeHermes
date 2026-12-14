import { IconGenderFemale, IconGenderMale } from '@tabler/icons-react'
import type { ReactElement } from 'react'

import { ListRow } from '@/app/settings/primitives'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'

import { type OxeegenVoice, oxeegenVoiceRegion } from './config'
import { useOxeegenStrings } from './strings'

const GENDER_ICON = {
  female: <IconGenderFemale aria-hidden className="size-4 shrink-0 text-pink-500" />,
  male: <IconGenderMale aria-hidden className="size-4 shrink-0 text-sky-500" />
} satisfies Record<OxeegenVoice['gender'], ReactElement>

interface OxeegenVoiceFieldProps {
  onChange: (value: string) => void
  /** The effective tts.openai.model: it names the active region, whose voices are offered. */
  ttsModel: unknown
  value: unknown
}

/** Settings > Voice > Speech > Voice: the active region's voices, women then men, each marked by
 *  gender. A voice of another region (left from before a region change) shows the default. */
export function OxeegenVoiceField({ onChange, ttsModel, value }: OxeegenVoiceFieldProps): ReactElement {
  const s = useOxeegenStrings()
  const { ttsVoice, ttsVoices } = oxeegenVoiceRegion(ttsModel).voice
  const current = ttsVoices.some(voice => voice.id === value) ? (value as string) : ttsVoice

  const groups: [string, OxeegenVoice['gender']][] = [
    [s.ttsVoicesFemale, 'female'],
    [s.ttsVoicesMale, 'male']
  ]

  return (
    <ListRow
      action={
        <Select onValueChange={onChange} value={current}>
          <SelectTrigger aria-label={s.ttsVoice} className="min-w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {groups.map(([label, gender]) => (
              <SelectGroup key={gender}>
                <SelectLabel>{label}</SelectLabel>
                {ttsVoices.filter(voice => voice.gender === gender).map(voice => (
                  <SelectItem key={voice.id} value={voice.id}>
                    <span className="inline-flex items-center gap-2">
                      {GENDER_ICON[voice.gender]}
                      {voice.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      }
      data-tour="field-tts.openai.voice"
      title={s.ttsVoice}
    />
  )
}
