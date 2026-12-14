import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyRouteMetadata, getRouteMetadata, indexablePaths } from '../src/config/routeMetadata.js'

describe('route metadata', () => {
  it('indexes the privacy notice', () => {
    expect(indexablePaths).toHaveLength(21)
    expect(indexablePaths).toContain('/privacy')
    expect(getRouteMetadata('/privacy')).toMatchObject({
      title: '隐私说明 | 第四舰队', canonical: 'https://star-citizen-team.cn/privacy'
    })
  })

  it('shares the same absolute PNG before and after hydration', () => {
    const image = 'https://star-citizen-team.cn/og-cover.png'
    expect(getRouteMetadata('/').image).toBe(image)
    const html = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
    expect(html.querySelector('[property="og:image"]').content).toBe(image)
    expect(html.querySelector('[name="twitter:image"]').content).toBe(image)
    expect(html.querySelector('[rel="apple-touch-icon"]').getAttribute('href')).toBe('/apple-touch-icon.png')
  })

  it('excludes private routes and APIs from crawling', () => {
    const rules = readFileSync('public/robots.txt', 'utf8').split(/\r?\n/)
    for (const path of ['/admin', '/api/', '/login', '/register', '/profile', '/application-status']) {
      expect(rules).toContain(`Disallow: ${path}`)
    }
  })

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

