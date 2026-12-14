import { jest } from '@jest/globals'
import { CircuitBreaker, CircuitOpenError } from '../../src/utils/circuitBreaker.js'

afterEach(() => { jest.useRealTimers() })

test('threshold, concurrent probe limit, failed probe and recovery', async () => {
  jest.useFakeTimers()
  const changes = jest.fn()
  const breaker = new CircuitBreaker({ name: 'test', failureThreshold: 2, onStateChange: changes })
  const fail = () => breaker.execute(async () => { throw new Error('down') })
  await expect(fail()).rejects.toThrow('down')
  expect(breaker.getStats().failures).toBe(1)
  await expect(fail()).rejects.toThrow('down')
  await expect(fail()).rejects.toBeInstanceOf(CircuitOpenError)
  jest.advanceTimersByTime(30_000)
  await expect(fail()).rejects.toThrow('down')
  expect(breaker.getState()).toBe('OPEN')
  jest.advanceTimersByTime(30_000)
  const probe = breaker.execute(async () => 'ok')
  expect(breaker.getState()).toBe('HALF_OPEN')
  await expect(fail()).rejects.toBeInstanceOf(CircuitOpenError)
  await expect(probe).resolves.toBe('ok')
  expect(breaker.getState()).toBe('CLOSED')
  expect(changes).toHaveBeenCalledTimes(5)
})

test('filtered errors and stale successes do not change open state', async () => {
  const breaker = new CircuitBreaker({ name: 'test', failureThreshold: 1, isFailure: e => e !== 'ignore' })
  await expect(breaker.execute(() => Promise.reject('ignore'))).rejects.toBe('ignore')
  let finish!: () => void
  const pending = breaker.execute(() => new Promise<void>(resolve => { finish = resolve }))
  await expect(breaker.execute(() => Promise.reject('fail'))).rejects.toBe('fail')
  finish()
  await pending
  expect(breaker.getState()).toBe('OPEN')
  breaker.reset()
  expect(breaker.getState()).toBe('CLOSED')
})
