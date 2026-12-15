import { withSpan } from '../observability/tracing.js'
import { getRedis, redisCircuit } from '../services/ai/redisClient.js'
import logger from '../utils/logger.js'

/** 单个缓存条目 */
export interface CacheEntry {
  /** 缓存的响应体（JSON 字符串） */
  body: string
  /** 缓存的 Content-Type */
  contentType: string
  /** 写入时间戳 (ms) */
  timestamp: number
  /** 预计算的 ETag */
  etag: string
  /** 命中次数 */
  hits: number
}

/**
 * 缓存存储
 * 两套路由按规范化路径和排序后的查询参数共享缓存。
 */
export class MemoryCache {
  private store = new Map<string, CacheEntry>()
  private maxEntries: number

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries
  }

  get(key: string): CacheEntry | undefined {
    return this.store.get(key)
  }

  set(key: string, entry: CacheEntry): void {
    // 容量控制：超出上限时淘汰最旧的 20%
    if (this.store.size >= this.maxEntries) {
      const toDelete = Math.max(1, Math.floor(this.maxEntries * 0.2))
      const entries = Array.from(this.store.entries())
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp)
      for (let i = 0; i < toDelete; i++) {
        this.store.delete(entries[i][0])
      }
      logger.warn('缓存容量达上限，淘汰条目', { deleted: toDelete, remaining: this.store.size })
    }
    this.store.set(key, entry)
  }

  delete(key: string): boolean {
    return this.store.delete(key)
  }

  /**
   * 按前缀删除（用于写操作后的缓存失效）
   */
  deleteByPrefix(prefix: string): number {
    let count = 0
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key)
        count++
      }
    }
    return count
  }

  /** 清空所有缓存 */
  clear(): number {
    const count = this.store.size
    this.store.clear()
    return count
  }

  /** 获取缓存统计 */
  getStats(): { size: number; maxEntries: number; totalHits: number; entries: Array<{ key: string; age: number; hits: number }> } {
    let totalHits = 0
    const entries: Array<{ key: string; age: number; hits: number }> = []
    const now = Date.now()
    for (const [key, entry] of this.store.entries()) {
      totalHits += entry.hits
      entries.push({ key, age: Math.round((now - entry.timestamp) / 1000), hits: entry.hits })
    }
    return { size: this.store.size, maxEntries: this.maxEntries, totalHits, entries }
  }
}

export const namespaces = ['stats', 'fleet', 'members', 'pilots', 'projects', 'settings']
type Snapshot = { entry?: CacheEntry; version: string }
export interface HttpCacheStore {
  readonly mode: 'memory' | 'redis'
  get(key: string): Promise<Snapshot>
  set(key: string, entry: CacheEntry, ttl: number, version: string): Promise<void>
  invalidateNamespace(name: string): Promise<void>
  clearAll(): Promise<number>
  getStats(): Promise<{ mode: string; size: number | null; versions?: Record<string, string> }>
}

export class MemoryCacheStore implements HttpCacheStore {
  readonly mode = 'memory'
  private generation = 0
  constructor(readonly cache = new MemoryCache()) {}
  async get(key: string) {
    return { entry: this.cache.get(key), version: String(this.generation) }
  }
  async set(key: string, entry: CacheEntry, _ttl: number, version: string) {
    if (version === String(this.generation)) this.cache.set(key, entry)
  }
  async invalidateNamespace(name: string) {
    this.generation++
    this.cache.deleteByPrefix('GET:/api/' + name)
  }
  async clearAll() {
    this.generation++
    return this.cache.clear()
  }
  async getStats() { return { mode: this.mode, ...this.cache.getStats() } }
}

const readSnapshot = `
local version = redis.call('GET', KEYS[1]) or '0'
return {version, redis.call('GET', 'httpcache:v' .. version .. ':' .. ARGV[1])}`

interface Client {
  eval(script: string, count: number, versionKey: string, key: string): Promise<unknown>
  get(key: string): Promise<string | null>
  set(key: string, value: string, mode: 'EX', ttl: number): Promise<unknown>
  incr(key: string): Promise<unknown>
}

export class RedisCacheStore implements HttpCacheStore {
  readonly mode = 'redis'
  constructor(private readonly client?: Client) {}
  private run<T>(fn: (redis: Client) => Promise<T>) {
    return withSpan('redis.cache', {}, () => redisCircuit.execute(() => fn(this.client ?? getRedis())))
  }
  private version(name: string) {
    return this.run(async redis => (await redis.get('httpcache:ver:' + name)) ?? '0')
  }
  async get(key: string): Promise<Snapshot> {
    const versionKey = 'httpcache:ver:' + key.split(/[/?]/)[2]
    const [version, raw] = await this.run(redis =>
      redis.eval(readSnapshot, 1, versionKey, key)) as [string, string | null]
    return { version, entry: raw ? JSON.parse(raw) : undefined }
  }
  async set(key: string, entry: CacheEntry, ttl: number, version: string) {
    // 只回填读取时的版本，失效前启动的慢请求无法污染新版本。
    await this.run(redis => redis.set('httpcache:v' + version + ':' + key, JSON.stringify(entry), 'EX', ttl))
  }
  async invalidateNamespace(name: string) {
    await this.run(redis => redis.incr('httpcache:ver:' + name))
  }
  async clearAll() {
    await Promise.all(namespaces.map(name => this.invalidateNamespace(name)))
    return namespaces.length
  }
  async getStats() {
    const versions = await Promise.all(namespaces.map(async name => [name, await this.version(name)]))
    return { mode: this.mode, size: null, versions: Object.fromEntries(versions) }
  }
}
