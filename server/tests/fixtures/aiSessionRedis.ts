import type { RedisLike } from '../../src/services/ai/sessionStore.js'

/** 完全本地的会话替身：比较与写入之间没有 await，对齐 Redis 的原子语义。 */
export function memorySessionRedis(): RedisLike {
  const values = new Map<string, string>()
  return {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => { values.set(key, value); return 'OK' },
    compareAndSet: async (key, expected, value) => {
      if (values.get(key) !== expected) return false
      values.set(key, value)
      return true
    },
  }
}
