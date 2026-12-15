import { cacheRequests } from '../observability/metrics.js'
/**
 * @file HTTP 缓存中间件
 * @description TTL 缓存 + ETag 条件请求 + Cache-Control 分层策略
 * @module server/middleware/cache
 */

import { Request, Response, NextFunction } from 'express'
import { createHash } from 'crypto'
import logger from '../utils/logger.js'

import { MemoryCacheStore, RedisCacheStore, type CacheEntry, type HttpCacheStore } from './cacheStore.js'
import { getRedisCircuitState, sharedRedisEnabled } from '../services/ai/redisClient.js'

/** 缓存配置（按路由模式匹配） */
export interface CacheRule {
  /** 规范化后精确匹配的路径 */
  path: string
  /** 缓存 TTL（秒），客户端仍须重新验证 */
  ttl: number
  /** 仅显式声明为公开的响应可被缓存 */
  public?: boolean
}

/** 默认缓存规则 */
const DEFAULT_RULES: CacheRule[] = [
  { path: '/api/stats', ttl: 60, public: true },
  { path: '/api/fleet', ttl: 30, public: true },
  { path: '/api/members', ttl: 30, public: true },
  { path: '/api/pilots', ttl: 30, public: true },
  { path: '/api/projects', ttl: 30, public: true },
  { path: '/api/settings', ttl: 60, public: true },
]

const local = new MemoryCacheStore()
export const memoryCache = local.cache
const configured: HttpCacheStore = sharedRedisEnabled() ? new RedisCacheStore() : local

let degraded = false

export function activeCache(store: HttpCacheStore = configured): HttpCacheStore {
  if (store.mode === 'memory') return store
  const open = getRedisCircuitState() === 'OPEN'
  if (open !== degraded) {
    void local.clearAll()
    degraded = open
  }
  return open ? local : store
}

/** 缓存规则 */
let cacheRules: CacheRule[] = [...DEFAULT_RULES]

/** 设置缓存规则 */
export function setCacheRules(rules: CacheRule[]): void {
  cacheRules = rules
}

/** 匹配缓存规则 */
function matchRule(method: string, path: string): CacheRule | null {
  if (method !== 'GET') return null
  for (const rule of cacheRules) {
    if (path === rule.path && rule.public === true) {
      return rule
    }
  }
  return null
}

function normalizePath(req: Request): string {
  return (req.originalUrl || (req.baseUrl || '') + req.path).split('?')[0].toLowerCase().replace(/^\/api\/v1\//, '/api/').replace(/\/$/, '')
}

/** 构建缓存键（包含排序后的查询参数，防止分页/筛选数据串台） */
function buildCacheKey(req: Request, path: string): string {
  const url = req.originalUrl || req.url || ''
  const params = new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1) : '')
  params.sort()
  return params.size ? `GET:${path}?${params}` : `GET:${path}`
}

/** 计算 ETag */
function computeETag(body: string): string {
  return '"' + createHash('md5').update(body).digest('hex') + '"'
}

/**
 * 缓存中间件工厂
 * @param skipAuthRoutes 是否跳过认证路由（默认 true）
 */
export function cacheMiddleware(options?: { skipAuthRoutes?: boolean }) {
  const { skipAuthRoutes = true } = options || {}

  return async function cacheHandler(req: Request, res: Response, next: NextFunction) {
    // 非 GET 不缓存
    if (req.method !== 'GET') {
      return next()
    }

    // 跳过认证路由（用户特定数据）
    const path = normalizePath(req)
    if (skipAuthRoutes && /^\/api\/(auth|admin)(?:\/|$)/.test(path)) {
      return next()
    }

    const rule = matchRule(req.method, path)
    if (!rule) {
      return next()
    }

    const cacheKey = buildCacheKey(req, path)
    const cacheStore = activeCache()
    let snapshot
    try {
      snapshot = await cacheStore.get(cacheKey)
    } catch {
      cacheRequests.inc({ result: 'miss' })
      logger.warn('缓存不可用，直查数据库', { path })
      return next()
    }
    const { entry, version } = snapshot
    const now = Date.now()

    // 检查缓存是否有效
    if (entry && (now - entry.timestamp) < rule.ttl * 1000) {
      cacheRequests.inc({ result: 'hit' })
      res.set('ETag', entry.etag)
      res.set('Cache-Control', 'public, no-cache')
      res.set('X-Cache', 'HIT')
      // ETag 条件请求
      const ifNoneMatch = req.headers['if-none-match']
      if (ifNoneMatch === entry.etag) {
        res.status(304).end()
        return
      }

      // 命中缓存
      entry.hits++
      res.set('Content-Type', entry.contentType)
      res.send(entry.body)
      return
    }

    cacheRequests.inc({ result: 'miss' })
    // Express 的 json 内部还会调用 send，只拦截一次。
    const originalJson = res.json.bind(res)

    res.json = function (body: unknown): Response {
      if (res.statusCode === 200 && (body as { success?: boolean })?.success === true &&
          !res.get?.('Set-Cookie') && !res.get?.('Cache-Control')) {
        cacheResponse(body, 'application/json; charset=utf-8')
      }
      return originalJson(body)
    }

    function cacheResponse(body: unknown, contentType: string): void {
      try {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body)
        const etag = computeETag(bodyStr)
        const entry: CacheEntry = {
          body: bodyStr,
          contentType,
          timestamp: Date.now(),
          etag,
          hits: 0,
        }
        void cacheStore.set(cacheKey, entry, rule!.ttl, version)
          .catch(() => logger.warn('缓存写入失败', { path }))
        res.set('ETag', etag)
        res.set('Cache-Control', 'public, no-cache')
        res.set('X-Cache', 'MISS')
      } catch {
        // 缓存写入失败不影响正常响应
        logger.warn('缓存写入失败', { path })
      }
    }

    next()
  }
}

/**
 * 缓存失效中间件
 * @description 在 POST/PUT/DELETE 操作后清除相关缓存
 */
export function cacheInvalidationMiddleware(req: Request, res: Response, next: NextFunction): void {
  // 只对写操作做失效
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next()
  }

  const resource = normalizePath(req).split('/').slice(0, 3).join('/')
  if (matchRule('GET', resource)) {
    const cacheStore = activeCache()
    const invalidate = async () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return
      const name = resource.slice('/api/'.length)
      const names = ['members', 'projects', 'pilots'].includes(name) ? [name, 'stats'] : [name]
      try {
        await Promise.all(names.map(n => cacheStore.invalidateNamespace(n)))
      } catch {
        logger.warn('缓存失效失败', { resource })
      }
    }
    if (cacheStore.mode === 'memory') res.once('finish', invalidate)
    else {
      // 写成功响应发出前完成版本递增，避免下一次请求在其他节点命中旧数据。
      const end = res.end.bind(res)
      res.end = function (...args: Parameters<Response['end']>) {
        res.end = end
        void invalidate().then(() => end(...args))
        return res
      } as Response['end']
    }
  }
  next()
}

export const clearAllCache = (store = activeCache()) => store.clearAll()
export const getCacheStats = () => activeCache().getStats()

export default cacheMiddleware
