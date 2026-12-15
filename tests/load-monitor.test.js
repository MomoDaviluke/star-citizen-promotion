import { afterEach, expect, test, vi } from 'vitest'
import { heapGrowth } from '../load-tests/config/thresholds.mjs'
import { sample } from '../load-tests/lib/monitor.mjs'

afterEach(() => vi.unstubAllGlobals())

test.each([['db_pool_active_connections 3', 3], ['', 7]])('monitor handles exponent and pool fallback %s', async (pool, expected) => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce({ ok: true, text: async () => 'nodejs_eventloop_lag_seconds 1.2e-5\n' + pool })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ checks: { poolStatus: { activeConnections: 7 } } }) }))
  expect(await sample()).toMatchObject({ eventLoopLag: 1.2e-5, poolActive: expected })
})

test('missing heap samples cannot become zero growth', () => {
  expect(heapGrowth(null, 100)).toBeNull()
  expect(heapGrowth(100, null)).toBeNull()
  expect(heapGrowth(100, 125)).toBe(25)
})
