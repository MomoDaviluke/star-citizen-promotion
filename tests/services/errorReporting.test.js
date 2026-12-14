import { afterEach, expect, it, vi } from 'vitest'
import { replayIntegration } from '@sentry/vue'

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
  expect(replayIntegration).toHaveBeenCalledWith({ maskAllText: true, blockAllMedia: true })
})
