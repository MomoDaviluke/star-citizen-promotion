// @vitest-environment node
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { VitePWA } from 'vite-plugin-pwa'
import config from '../vite.config.js'

vi.mock('vite-plugin-pwa', () => ({ VitePWA: vi.fn(() => []) }))
vi.mock('vite', () => ({ defineConfig: value => value, loadEnv: () => ({}) }))

describe('PWA caching policy', () => {
  let workbox, build, manifest

  beforeAll(() => {
    build = config({ mode: 'production' }).build
    manifest = VitePWA.mock.lastCall[0].manifest
    workbox = VitePWA.mock.lastCall[0].workbox
  })

  it('keeps Sentry out of the offline shell', () => {
    expect(build.rollupOptions.output.manualChunks('/node_modules/@sentry/vue/index.js')).toBe('vendor-sentry')
    expect(build.rollupOptions.output.manualChunks('/node_modules/@sentry-internal/replay/index.js')).toBe('vendor-sentry')
    expect(build.rollupOptions.output.manualChunks('/src/services/sentrySdk.js')).toBe('vendor-sentry')
    expect(workbox.globIgnores).toContain('**/vendor-sentry-*.js')
  })

  it('targets Safari 15 and ES2020', () => {
    expect(build.target).toEqual(['es2020', 'safari15'])
  })

  it('ships branded install icons', () => {
    expect(manifest).toMatchObject({
      name: '第四舰队 · Stellar Nexus', short_name: '第四舰队', theme_color: '#030810'
    })
    for (const size of [192, 512]) {
      const src = `/pwa-icon-${size}.png`
      expect(manifest.icons).toContainEqual({ src, sizes: `${size}x${size}`, type: 'image/png' })
      const png = readFileSync(`public${src}`)
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size])
    }
  })

  function matchingRule(path, destination) {
    const url = new URL(path, 'https://local.example')
    return workbox.runtimeCaching.find(({ urlPattern }) => (
      urlPattern instanceof RegExp ? urlPattern.test(url.href) : urlPattern({ url, sameOrigin: url.origin === 'https://local.example', request: { destination } })
    ))
  }

  it.each(['/api', '/api/v1/status', '/ai', '/ai/media/preview.png'])(
    'keeps dynamic requests off the service worker cache: %s',
    path => {
      expect(matchingRule(path)?.handler).toBe('NetworkOnly')
      expect(workbox.navigateFallbackDenylist.some(rule => rule.test(path))).toBe(true)
    }
  )

  it('still caches static images and fonts', () => {
    expect(matchingRule('/images/hero.webp', 'image')?.handler).toBe('StaleWhileRevalidate')
    expect(matchingRule('/fonts/display.woff2', 'font')?.handler).toBe('CacheFirst')
    expect(matchingRule('https://third-party.invalid/hero.webp', 'image')).toBeUndefined()
    expect(matchingRule('/api/fleet/cover.webp', 'image')?.handler).toBe('NetworkOnly')
  })

  it('precaches the shell instead of every gallery image', () => {
    expect(workbox.globPatterns).toContain('index.html')
    expect(workbox.globPatterns).not.toContain('**/*.{js,css,html,ico,png,svg,webp,woff2}')
    expect(workbox.maximumFileSizeToCacheInBytes).toBeLessThanOrEqual(1024 * 1024)
  })

  it('retires only the old API response cache when the new worker activates', async () => {
    const cleanup = 'pwa-retire-api-cache.js'
    expect(workbox.importScripts).toContain(cleanup)
    const source = readFileSync(`public/${cleanup}`, 'utf8')
    const addEventListener = vi.fn()
    const deleteCache = vi.fn().mockResolvedValue(true)
    const waitUntil = vi.fn()
    runInNewContext(source, { self: { addEventListener, caches: { delete: deleteCache } } })
    expect(addEventListener.mock.lastCall[0]).toBe('activate')
    addEventListener.mock.lastCall[1]({ waitUntil })
    expect(deleteCache.mock.calls).toEqual([['api-cache']])
    expect(waitUntil).toHaveBeenCalledOnce()
    await waitUntil.mock.lastCall[0]
  })
})
