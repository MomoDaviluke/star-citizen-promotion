import express from 'express'
import request from 'supertest'
import { RedisRateLimitStore } from '../../src/middleware/redisRateLimitStore.js'
import { createRateLimiter, normalizeClientIp } from '../../src/middleware/rateLimiters.js'

test('mapped IPv4 and equivalent IPv6 /64 addresses', () => {
  expect(normalizeClientIp('::ffff:192.0.2.1')).toBe('192.0.2.1')
  expect(normalizeClientIp('2001:db8::1')).toBe(normalizeClientIp('2001:0db8:0:0:1::2'))
  expect(normalizeClientIp('2001:db8::1')).not.toBe(normalizeClientIp('2001:db8:0:1::1'))
})

test('atomic shared window resets and falls back to local 429 on disconnection', async () => {
  let count = 0
  let offline = false
  const calls: unknown[][] = []
  const redis = { async eval(...args: unknown[]) {
    if (offline) throw new Error('offline')
    calls.push(args)
    return [++count, 1000]
  }}
  const node = () => express().use(createRateLimiter({ prefix: 'demo', windowMs: 1000, max: 1,
    store: new RedisRateLimitStore('demo', redis) })).get('/', (_, res) => res.send('ok'))
  const a = node(), b = node()
  await request(a).get('/').expect(200)
  await request(b).get('/').expect(429)
  expect(calls[0]).toEqual([expect.stringMatching(/INCR.*PEXPIRE.*PTTL/s), 1, 'limit:demo:127.0.0.1', 1000])
  count = 0
  await request(b).get('/').expect(200)
  offline = true
  await request(a).get('/').expect(200)
  const response = await request(a).get('/').expect(429)
  expect(response.body).toEqual({ success: false, error: expect.any(String) })
})

test.each([
  ['::', '0:0:0:0::/64'], ['::1', '0:0:0:0::/64'], ['fe80::1%eth0', 'fe80:0:0:0::/64'],
  ['::ffff:' + [203, 0, 113, 9].join('.'), [203, 0, 113, 9].join('.')], ['invalid', 'invalid'],
  ['::ffff:1.2.3.4', '1.2.3.4']
])('normalize %s', (ip, expected) => expect(normalizeClientIp(ip)).toBe(expected))

test('missing TTL uses window and decrement returns a value', async () => {
  const scripts: string[] = []
  const store = new RedisRateLimitStore('ttl', { async eval(script) { scripts.push(script); return [1, -1] } })
  store.init({ windowMs: 3000 } as never)
  try {
    const now = Date.now()
    expect((await store.increment('ip')).resetTime.getTime()).toBeGreaterThanOrEqual(now + 3000)
    await store.decrement('ip')
    expect(scripts[1]).toMatch(/return 1/)
  } finally { store.shutdown() }
})

test('local fallback evicts oldest key at capacity', async () => {
  const store = new RedisRateLimitStore('bounded', { async eval() { throw Error('offline') } }, 2)
  store.init({ windowMs: 60000 } as never)
  try {
    for (const key of ['a', 'b', 'c']) await store.increment(key)
    expect((await store.increment('b')).totalHits).toBe(2)
    expect((await store.increment('a')).totalHits).toBe(1)
  } finally { store.shutdown() }
})
