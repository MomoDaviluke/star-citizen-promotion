import { RedisCacheStore } from '../../src/middleware/cacheStore.js'

test('two nodes invalidate by version, including late fills and clearAll, without scanning keys', async () => {
  const data = new Map<string, string>()
  const redis = {
    async get() { throw Error('split read') },
    async eval(script: string, count: number, versionKey: string, cacheKey: string) {
      expect(script).toMatch(/GET.*KEYS.*GET.*ARGV/s)
      expect(count).toBe(1)
      const version = data.get(versionKey) ?? '0'
      return [version, data.get('httpcache:v' + version + ':' + cacheKey) ?? null]
    },
    async set(k: string, v: string) { data.set(k, v) },
    async incr(k: string) { data.set(k, String(Number(data.get(k) ?? 0) + 1)) },
    keys() { throw Error('must never scan') },
  }
  const a = new RedisCacheStore(redis), b = new RedisCacheStore(redis)
  const key = 'GET:/api/members?page=1'
  const entry = { body: 'old', timestamp: Date.now(), contentType: 'text/plain', hits: 0, etag: 'a' }
  const { version } = await a.get(key)
  await a.set(key, entry, 30, version)
  expect((await b.get(key)).entry).toEqual(entry)
  await a.invalidateNamespace('members')
  await b.set(key, entry, 30, version)
  const miss = await b.get(key)
  expect(miss.entry).toBeUndefined()
  await b.set(key, { ...entry, body: 'new' }, 30, miss.version)
  expect((await a.get(key)).entry?.body).toBe('new')
  await a.clearAll()
  expect((await b.get(key)).entry).toBeUndefined()
  expect(data.get('httpcache:ver:members')).toBe('2')
  expect(data.get('httpcache:ver:settings')).toBe('1')
})

test('open circuit uses fresh memory and discards it on recovery', async () => {
  const { activeCache } = await import('../../src/middleware/cache.js')
  const { redisCircuit } = await import('../../src/services/ai/redisClient.js')
  const store = new RedisCacheStore()
  const key = 'GET:/api/stats'
  for (let i = 0; i < 5; i++) await redisCircuit.execute(async () => { throw Error('offline') }).catch(() => {})
  const fallback = activeCache(store)
  expect(fallback.mode).toBe('memory')
  const { version } = await fallback.get(key)
  await fallback.set(key, { body: 'old', timestamp: Date.now(), contentType: 'text/plain', hits: 0, etag: 'a' }, 10, version)
  redisCircuit.reset()
  expect(activeCache(store)).toBe(store)
  expect((await fallback.get(key)).entry).toBeUndefined()
})
