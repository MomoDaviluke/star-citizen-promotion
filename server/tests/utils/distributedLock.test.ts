import { jest } from '@jest/globals'
import { InMemoryLock, redisLock } from '../../src/utils/distributedLock.js'

test('expiry permits a successor and stale token cannot release it', async () => {
  jest.useFakeTimers()
  try {
    const lock = new InMemoryLock()
    const first = await lock.acquire('a', 100)
    expect(await lock.acquire('a', 100)).toBeNull()
    jest.advanceTimersByTime(101)
    const second = await lock.acquire('a', 100)
    expect(await first!.release()).toBe(false)
    expect(await lock.acquire('a', 100)).toBeNull()
    expect(await second!.release()).toBe(true)
  } finally { jest.useRealTimers() }
})

test('Redis release compares ownership atomically', async () => {
  const set = jest.fn(async () => 'OK')
  const evaluate = jest.fn(async () => 0)
  const lease = await redisLock({ set, eval: evaluate }, 'job', 500)
  expect(set).toHaveBeenCalledWith('job', expect.any(String), 'PX', 500, 'NX')
  expect(await lease!.release()).toBe(false)
  expect(evaluate).toHaveBeenCalledWith(expect.stringMatching(/GET.*ARGV.*DEL/s), 1, 'job', set.mock.calls[0][1])
})
