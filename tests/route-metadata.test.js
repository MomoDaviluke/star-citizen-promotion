import { describe, expect, it } from 'vitest'
import { applyRouteMetadata, getRouteMetadata, indexablePaths } from '../src/config/routeMetadata.js'

describe('route metadata', () => {
  it('resolves stable ship metadata without including query or fragments', () => {
    expect(getRouteMetadata('/fleet/400i?tab=specs#range')).toMatchObject({
      title: 'Origin 400i | 第四舰队',
      canonical: 'https://star-citizen-team.cn/fleet/400i'
    })
    expect(indexablePaths).toContain('/fleet/400i')
  })

  it('removes public metadata for private or unknown routes, and restores it after navigation', () => {
    const page = document.implementation.createHTMLDocument()
    applyRouteMetadata('/fleet/400i', page)
    expect(page.head.querySelector('link[rel=canonical]').getAttribute('href')).toContain('/fleet/400i')
    applyRouteMetadata('/application-status', page)
    expect(page.head.querySelector('link[rel=canonical]')).toBeNull()
    expect(page.head.querySelector('meta[name=robots]').content).toBe('noindex,follow')
    expect(getRouteMetadata('/fleet/constructor').canonical).toBeNull()
    applyRouteMetadata('/projects', page)
    expect(page.head.querySelector('meta[name=robots]')).toBeNull()
    expect(page.head.querySelector('meta[property="og:url"]').content).toContain('/projects')
  })
})

