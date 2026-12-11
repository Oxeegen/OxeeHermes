import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { Codicon } from '@/components/ui/codicon'
import { PixelIcon } from '@/components/ui/pixel-icon'
import { $shellChoice } from '@/store/shell-variant'

import { PIXEL_ICONS } from './smooth-icons'

afterEach(() => {
  cleanup()
  $shellChoice.set(null)
})

// Smooth icons: the redesign draws Lucide strokes where upstream drew 8-bit Pixelarticons.
it('draws the redesign icons as round Lucide strokes, not pixel blocks', () => {
  $shellChoice.set(true)
  const { container } = render(
    <>
      <Codicon name="gear" />
      <PixelIcon name="search" />
    </>
  )

  for (const svg of container.querySelectorAll('svg')) {
    expect(svg.getAttribute('stroke')).toBe('currentColor')
    expect(svg.getAttribute('stroke-linecap')).toBe('round')
    expect(svg.getAttribute('fill')).toBe('none')
  }
})

it('gives every name a glyph that renders', () => {
  for (const [name, Glyph] of Object.entries(PIXEL_ICONS)) {
    const { container } = render(<Glyph />)

    expect(container.querySelector('svg > *'), name).not.toBeNull()
    cleanup()
  }
})
