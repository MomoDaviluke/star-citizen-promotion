import { jest } from '@jest/globals'
const query = jest.fn(async () => ({ affectedRows: 1 }))
jest.unstable_mockModule('../src/database/pool.js', () => ({ query }))
const { cleanupAuditLogs } = await import('../src/middleware/auditLogger.js')
const { MonitorScheduler } = await import('../src/monitoring/scheduler.js')
const { InMemoryLock } = await import('../src/utils/distributedLock.js')

test('two workers execute evaluation and both cleanups once even with staggered ticks', async () => {
  const lock = new InMemoryLock()
  const acquireLock = lock.acquire.bind(lock)
  const evaluate = jest.fn(async () => [])
  const purgeResolvedBefore = jest.fn(async () => 1)
  const make = () => new MonitorScheduler({ collect: async () => ({}), recentErrors: () => [] } as never,
    { evaluate, setRecentErrors() {} } as never, { acquireLock, purger: { purgeResolvedBefore } })
  const a = make(), b = make()
  await Promise.all([a.tick(), b.tick(), cleanupAuditLogs(acquireLock), cleanupAuditLogs(acquireLock)])
  await b.tick()
  expect(evaluate).toHaveBeenCalledTimes(1)
  expect(purgeResolvedBefore).toHaveBeenCalledTimes(1)
  expect(query).toHaveBeenCalledTimes(1)
})
