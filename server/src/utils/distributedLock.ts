import logger from './logger.js'
import { randomUUID } from 'node:crypto'
import { getRedis, redisCircuit, sharedRedisEnabled } from '../services/ai/redisClient.js'

interface Lease { release(): Promise<boolean> }
export type AcquireLock = (key: string, ttlMs: number) => Promise<Lease | null>

export class InMemoryLock {
  private owners = new Map<string, { token: string; expires: number }>()
  async acquire(key: string, ttlMs: number): Promise<Lease | null> {
    const now = Date.now()
    for (const [name, lease] of this.owners) if (lease.expires <= now) this.owners.delete(name)
    if (this.owners.has(key)) return null
    const token = randomUUID()
    this.owners.set(key, { token, expires: now + ttlMs })
    return { release: async () => this.owners.get(key)?.token === token && this.owners.delete(key) }
  }
}

interface Client {
  set(key: string, value: string, px: 'PX', ttl: number, nx: 'NX'): Promise<string | null>
  eval(script: string, count: number, key: string, token: string): Promise<unknown>
}

const releaseScript = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`

export async function redisLock(client: Client, key: string, ttlMs: number): Promise<Lease | null> {
  const token = randomUUID()
  const ok = await redisCircuit.execute(() => client.set(key, token, 'PX', ttlMs, 'NX'))
  if (!ok) return null
  return { release: async () => (await redisCircuit.execute(() => client.eval(releaseScript, 1, key, token))) === 1 }
}

const local = new InMemoryLock()
let warnAfter = 0
export const acquireLock: AcquireLock = async (key, ttl) => {
  const fallback = (process.env.RUN_MODE || 'all') === 'all' || process.env.LOCK_FALLBACK_IN_MEMORY === 'true'
  if (!sharedRedisEnabled() && fallback) return local.acquire(key, ttl)
  try {
    if (sharedRedisEnabled()) return await redisLock(getRedis(), key, ttl)
  } catch {
    // 只有 Redis 异常才允许降级，NX 未命中表示锁已被占用。
  }
  if (Date.now() >= warnAfter) {
    warnAfter = Date.now() + 60_000
    logger.warn('Redis 锁不可用', { fallback })
  }
  return fallback ? local.acquire(key, ttl) : null
}

// 任务结束不提前释放周期标记，错峰启动的副本也只能执行一次。
export async function claimPeriod(acquire: AcquireLock | undefined, job: string, interval: number) {
  if (!acquire) return true
  const period = Math.floor(Date.now() / interval)
  return Boolean(await acquire('worker:' + job + ':' + period, interval * 2))
}
