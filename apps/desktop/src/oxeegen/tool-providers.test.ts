import { describe, expect, it } from 'vitest'

import { oxeegenToolProviders } from './settings-policy'

describe('oxeegenToolProviders', () => {
  it('drops the Nous Subscription rows and keeps own-key and local backends', () => {
    const rows = [
      { name: 'Nous Subscription', requires_nous_auth: true },
      { name: 'Firecrawl', requires_nous_auth: false },
      { name: 'Local Browser' }
    ]

    expect(oxeegenToolProviders(rows).map(r => r.name)).toEqual(['Firecrawl', 'Local Browser'])
  })
})
