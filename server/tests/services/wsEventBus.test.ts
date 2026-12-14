import { jest } from '@jest/globals'
import { fakeBuses } from './fakeBuses.js'

test('publish locally and remotely once, ignoring self echoes', async () => {
  const [a, b] = fakeBuses()
  const handlers = () => ({ revoke: jest.fn(), user: jest.fn(), broadcast: jest.fn() })
  const left = handlers(), right = handlers()
  await a.start(left)
  await b.start(right)
  await a.publishToUser('u', { n: 1 })
  await b.publishBroadcast({ n: 2 })
  await a.publishRevoke('u')
  for (const h of [left, right]) {
    expect(h.user.mock.calls).toEqual([['u', { n: 1 }]])
    expect(h.broadcast.mock.calls).toEqual([[{ n: 2 }]])
    expect(h.revoke.mock.calls).toEqual([['u']])
  }
  await a.close()
  await b.close()
})

test('failed initial subscription retries without duplicating listeners and stops on close', async () => {
  jest.useFakeTimers()
  try {
    const { RedisWsEventBus } = await import('../../src/services/wsEventBus.js')
    const sub = { on: jest.fn(), subscribe: jest.fn(async () => { throw Error('offline') }), disconnect() {} }
    const bus = new RedisWsEventBus({ publish: async () => 0, disconnect() {} }, sub)
    await bus.start({ revoke() {}, user() {}, broadcast() {} })
    await jest.advanceTimersByTimeAsync(5000)
    expect(sub.subscribe).toHaveBeenCalledTimes(2)
    expect(sub.on).toHaveBeenCalledTimes(2)
    await bus.close()
    await jest.advanceTimersByTimeAsync(5000)
    expect(sub.subscribe).toHaveBeenCalledTimes(2)
  } finally { jest.useRealTimers() }
})

test('start attaches once and ready restores subscriptions', async () => {
  const { EventEmitter } = await import('node:events')
  const { RedisWsEventBus } = await import('../../src/services/wsEventBus.js')
  const sub = Object.assign(new EventEmitter(), { subscribe: jest.fn(async () => 1), disconnect() {} })
  const bus = new RedisWsEventBus({ publish: async () => 0, disconnect() {} }, sub)
  const handlers = { revoke() {}, user() {}, broadcast() {} }
  await bus.start(handlers)
  await bus.start(handlers)
  expect(sub.listenerCount('message')).toBe(1)
  expect(sub.subscribe).toHaveBeenCalledTimes(1)
  sub.emit('ready')
  expect(sub.subscribe).toHaveBeenCalledTimes(2)
  await bus.close()
  sub.emit('ready')
  expect(sub.subscribe).toHaveBeenCalledTimes(2)
})
