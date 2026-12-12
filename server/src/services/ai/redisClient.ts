/**
 * @file Redis 客户端
 * @description 用于 LLM 响应缓存,单例模式
 * @module server/services/ai/redisClient
 */

import { Redis } from 'ioredis'
import { aiConfig } from '../../config/ai.js'
import type { RedisLike } from './sessionStore.js'

let _client: Redis | null = null

export function getRedis(): Redis {
  if (!_client) {
    _client = new Redis(aiConfig.redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
    })
    _client.on('error', () => {
      console.error('[redisClient] Connection error')
    })
  }
  return _client
}

/**
 * 缓存 JSON 数据
 */
export async function cacheSet(key: string, value: unknown, ttlSeconds: number = aiConfig.cacheTtl): Promise<void> {
  const client = getRedis()
  await client.set(key, JSON.stringify(value), 'EX', ttlSeconds)
}

/**
 * 读取缓存 JSON 数据,未命中返回 null
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedis()
  const raw = await client.get(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export async function closeRedis(): Promise<void> {
  if (_client) {
    await _client.quit()
    _client = null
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
  const client = getRedis()
  return {
    get: key => client.get(key),
    set: (key, value, mode, ttl) => client.set(key, value, mode, ttl),
    compareAndSet: async (key, expected, value, ttl) =>
      (await client.eval(SAVE_IF_CURRENT, 1, key, expected, value, ttl)) === 1,
  }
}
