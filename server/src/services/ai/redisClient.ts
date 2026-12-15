import { withSpan } from '../../observability/tracing.js'
/**
 * @file Redis 客户端
 * @description 用于 LLM 响应缓存,单例模式
 * @module server/services/ai/redisClient
 */

import { CircuitBreaker } from '../../utils/circuitBreaker.js'
import logger from '../../utils/logger.js'
import { Redis } from 'ioredis'
import { aiConfig } from '../../config/ai.js'
import type { RedisLike } from './sessionStore.js'

let _client: Redis | null = null
const circuit = new CircuitBreaker({ name: 'redis' })

export const redisCircuit = circuit
export const sharedRedisEnabled = () => Boolean(process.env.REDIS_URL) &&
  (process.env.NODE_ENV !== 'test' || process.env.ENABLE_SHARED_REDIS === 'true')

export const getRedisCircuitState = () => circuit.getState()
export const resetRedisCircuit = () => circuit.reset()

export function getRedis(): Redis {
  if (!_client) {
    _client = new Redis(aiConfig.redisUrl, {
      connectTimeout: 2000,
      commandTimeout: 2000,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      lazyConnect: false,
    })
    _client.on('error', () => {
      logger.warn('Redis 连接失败')
    })
  }
  return _client
}

// 禁用离线队列后，首次请求必须等连接就绪，否则每个副本都会独立计数。
export async function prepareSharedRedis() {
  if (!sharedRedisEnabled()) return
  const client = getRedis()
  if (client.status === 'ready') return
  await new Promise<void>(resolve => {
    const done = () => {
      clearTimeout(timer)
      client.off('ready', done)
      client.off('error', done)
      resolve()
    }
    const timer = setTimeout(done, 2500)
    client.once('ready', done)
    client.once('error', done)
  })
}

/**
 * 缓存 JSON 数据
 */
export async function cacheSet(key: string, value: unknown, ttlSeconds: number = aiConfig.cacheTtl): Promise<void> {
  const payload = JSON.stringify(value)
  await withSpan('redis.set', () => ({ 'circuit.state': circuit.getState() }), () => circuit.execute(() => getRedis().set(key, payload, 'EX', ttlSeconds)))
}

/**
 * 读取缓存 JSON 数据,未命中返回 null
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await withSpan('redis.get', () => ({ 'circuit.state': circuit.getState() }), () => circuit.execute(() => getRedis().get(key)))
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export async function closeRedis(): Promise<void> {
  if (_client) {
    const client = _client
    _client = null
    if (client.status && client.status !== 'ready') client.disconnect()
    else await client.quit()
  }
}

// 比较原始 JSON 字符串，避免 Lua 重新编码时把画像里的空数组转为空对象。
// GET + SET EX 在同一脚本中原子完成，跨进程生效；过期的会话不会被重建。
const SAVE_IF_CURRENT = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1
`

export function getRedisClient(): RedisLike {
  return {
    get: key => withSpan('redis.get', () => ({ 'circuit.state': circuit.getState() }), () => circuit.execute(() => getRedis().get(key))),
    set: (key, value, mode, ttl) => withSpan('redis.set', () => ({ 'circuit.state': circuit.getState() }), () => circuit.execute(() => getRedis().set(key, value, mode, ttl))),
    compareAndSet: async (key, expected, value, ttl) =>
      (await withSpan('redis.eval', () => ({ 'circuit.state': circuit.getState() }), () => circuit.execute(() => getRedis().eval(SAVE_IF_CURRENT, 1, key, expected, value, ttl)))) === 1,
  }
}
