import { afterEach, expect, it, vi } from 'vitest'
import { init, replayIntegration } from '@sentry/vue'

vi.mock('@sentry/vue', () => ({
  init: vi.fn(),
  browserTracingIntegration: vi.fn(),
  replayIntegration: vi.fn()
}))

afterEach(() => vi.unstubAllEnvs())

it('masks text and blocks media in production replays', async () => {
  vi.stubEnv('PROD', true)
  vi.stubEnv('VITE_SENTRY_DSN', 'https://example.invalid/1')
  const { initErrorReporting } = await import('@/services/errorReporting')
  initErrorReporting({}, {})
  await vi.dynamicImportSettled()
  const options = init.mock.lastCall[0]
  expect(options.sendDefaultPii).toBe(false)
  const event = options.beforeSend({
    request: { url: 'https://example.org/status#token=x', query_string: 'token=x' },
    breadcrumbs: [{ data: { url: '/api?key=x', Token: 'x', apiKEY: 'x', secret: 'x', Password: 'x', receiptId: 'x', from: '/#a=b', to: '/next?secret=x' } }, {}]
  })
  expect(event.request).not.toHaveProperty('query_string')
  expect(event.request.url).toBe('https://example.org/status')
  expect(event.breadcrumbs[0].data).toEqual({ url: '/api', from: '/', to: '/next' })
  expect(replayIntegration).toHaveBeenCalledWith({ maskAllText: true, blockAllMedia: true })
})
