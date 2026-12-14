import { jest } from '@jest/globals'
import logger from '../../src/utils/logger.js'

const query = jest.fn(async () => ({ affectedRows: 1 }))
jest.unstable_mockModule('../../src/database/pool.js', () => ({ query }))
jest.unstable_mockModule('../../src/services/ai/redisClient.js', () => ({
  sharedRedisEnabled: () => true,
  getRedis: () => ({ set: async () => { throw Error('offline') } }),
  redisCircuit: { execute: (run: () => unknown) => run() }
}))

test.each(['all', 'worker'])('%s handles Redis failure once per minute', async mode => {
  query.mockClear()
  jest.replaceProperty(process, 'env', { ...process.env, RUN_MODE: mode, LOCK_FALLBACK_IN_MEMORY: 'false' })
  const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger)
  jest.useFakeTimers({ now: mode === 'all' ? 172800000 : 345600000 })
  try {
    const { acquireLock, claimPeriod } = await import('../../src/utils/distributedLock.js')
    const { MonitorScheduler } = await import('../../src/monitoring/scheduler.js')
    const { cleanupAuditLogs } = await import('../../src/middleware/auditLogger.js')
    const collect = jest.fn(async () => ({}))
    const purgeResolvedBefore = jest.fn(async () => 0)
    const scheduler = new MonitorScheduler(
      { collect, recentErrors: () => [] } as never,
      { setRecentErrors() {}, evaluate: async () => [] } as never,
      { acquireLock, purger: { purgeResolvedBefore } }
    )
    for (let i = 0; i < 2; i++) {
      await scheduler.tick()
      await cleanupAuditLogs(acquireLock)
    }
    for (const action of [collect, query, purgeResolvedBefore]) {
      expect(action).toHaveBeenCalledTimes(mode === 'all' ? 1 : 0)
    }
    expect(warn).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(60000)
    expect(await claimPeriod(acquireLock, 'monitor', 5000)).toBe(mode === 'all')
    expect(warn).toHaveBeenCalledTimes(2)
  } finally { jest.useRealTimers(); jest.restoreAllMocks() }
})
