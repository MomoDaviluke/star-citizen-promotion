import { MemoryStore, type Options, type Store } from 'express-rate-limit'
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
  private readonly local = new MemoryStore()
  private windowMs = 0
  private warnAfter = 0

  constructor(readonly prefix: string, private readonly client?: Client) {}

  init(options: Options) {
    this.windowMs = options.windowMs
    this.local.init(options)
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
      return { totalHits, resetTime: new Date(Date.now() + ttl) }
    }, () => this.local.increment(key))
  }

  decrement(key: string) {
    return this.run(key, "if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then redis.call('DECR', KEYS[1]) end",
      () => undefined, () => this.local.decrement(key))
  }

  resetKey(key: string) {
    return this.run(key, "return redis.call('DEL', KEYS[1])", () => undefined, () => this.local.resetKey(key))
  }

  shutdown() { this.local.shutdown() }
}
