import type { Options, Store } from 'express-rate-limit'
import { getRedis, redisCircuit } from '../services/ai/redisClient.js'
import logger from '../utils/logger.js'

const increment = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {hits, redis.call('PTTL', KEYS[1])}`

interface Client {
  eval(script: string, count: number, key: string, ttl?: number): Promise<unknown>
}

export class RedisRateLimitStore implements Store {
  private readonly local = new Map<string, { totalHits: number; resetTime: Date }>()
  private windowMs = 0
  private warnAfter = 0

  constructor(readonly prefix: string, private readonly client?: Client, private readonly capacity = 10_000) {}

  init(options: Options) {
    this.windowMs = options.windowMs
  }

  private async incrementLocal(key: string) {
    const now = Date.now()
    let entry = this.local.get(key)
    if (!entry || entry.resetTime.getTime() <= now) {
      this.local.delete(key)
      if (this.local.size >= this.capacity) this.local.delete(this.local.keys().next().value!)
      entry = { totalHits: 0, resetTime: new Date(now + this.windowMs) }
      this.local.set(key, entry)
    }
    entry.totalHits++
    return { ...entry }
  }

  private async run<T>(key: string, script: string, parse: (result: unknown) => T, fallback: () => Promise<T>) {
    try {
      const result = await redisCircuit.execute(() =>
        (this.client ?? getRedis()).eval(script, 1, 'limit:' + this.prefix + ':' + key, this.windowMs))
      return parse(result)
    } catch {
      if (Date.now() >= this.warnAfter) {
        this.warnAfter = Date.now() + 60_000
        logger.warn('Redis 限流降级至本机', { prefix: this.prefix })
      }
      return fallback()
    }
  }

  increment(key: string) {
    return this.run(key, increment, result => {
      const [totalHits, ttl] = result as [number, number]
      return { totalHits, resetTime: new Date(Date.now() + (ttl > 0 ? ttl : this.windowMs)) }
    }, () => this.incrementLocal(key))
  }

  decrement(key: string) {
    return this.run(key, "if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then redis.call('DECR', KEYS[1]) end return 1",
      () => undefined, async () => {
        const entry = this.local.get(key)
        if (entry && entry.totalHits > 0) entry.totalHits--
      })
  }

  resetKey(key: string) {
    return this.run(key, "return redis.call('DEL', KEYS[1])", () => undefined, async () => { this.local.delete(key) })
  }

  shutdown() { this.local.clear() }
}
