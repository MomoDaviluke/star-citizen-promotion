/**
 * @file 缓存中间件测试
 * @description 覆盖 TTL 缓存、ETag 条件请求、缓存失效、容量控制
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'
import type { Request, Response } from 'express'
import { EventEmitter } from 'node:events'

// Mock logger
jest.mock('../../src/utils/logger.js', () => ({
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  }
}))

// ---- Helpers -------------------------------------------------------
function createMockReq(overrides: Record<string, unknown> = {}) {
  return {
    method: 'GET',
    path: '/api/members',
    headers: {} as Record<string, string | string[] | undefined>,
    ...overrides,
  } as unknown as Request
}

function createMockRes() {
  const headers: Record<string, string> = {}
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200,
    headers,
    _body: null as unknown,
    set: function (key: string, value: string) {
      headers[key] = value
      return res
    },
    json: function (body: unknown) {
      res._body = body
      return res
    },
    send: function (body: unknown) {
      res._body = body
      return res
    },
    end: function () {
      return res
    },
    status: function (code: number) {
      res.statusCode = code
      return res
    },
  })
  return res as typeof res & Response
}

function createNextFn() {
  return jest.fn()
}

const {
  memoryCache,
  cacheMiddleware,
  cacheInvalidationMiddleware,
  clearAllCache,
  getCacheStats,
  setCacheRules,
} = await import('../../src/middleware/cache.js')

describe('MemoryCache', () => {
  beforeEach(async () => {
    await clearAllCache()
  })

  describe('get / set / delete', () => {
    it('未设置的 key 应返回 undefined', async () => {
      expect(memoryCache.get('test')).toBeUndefined()
    })

    it('set 后 get 应返回相同值', async () => {
      memoryCache.set('test', { body: 'hello', contentType: 'text/plain', timestamp: Date.now(), etag: 'abc', hits: 0 })
      const entry = memoryCache.get('test')
      expect(entry?.body).toBe('hello')
    })

    it('delete 应移除条目', async () => {
      memoryCache.set('test', { body: 'x', contentType: 'text/plain', timestamp: Date.now(), etag: 'abc', hits: 0 })
      expect(memoryCache.delete('test')).toBe(true)
      expect(memoryCache.get('test')).toBeUndefined()
    })
  })

  describe('deleteByPrefix', () => {
    it('应按前缀删除多条', async () => {
      const now = Date.now()
      memoryCache.set('GET:/api/members', { body: 'a', contentType: 'application/json', timestamp: now, etag: 'a', hits: 0 })
      memoryCache.set('GET:/api/members/123', { body: 'b', contentType: 'application/json', timestamp: now, etag: 'b', hits: 0 })
      memoryCache.set('GET:/api/pilots', { body: 'c', contentType: 'application/json', timestamp: now, etag: 'c', hits: 0 })

      const deleted = memoryCache.deleteByPrefix('GET:/api/members')
      expect(deleted).toBe(2)
      expect(memoryCache.get('GET:/api/pilots')).toBeDefined()
    })
  })

  describe('clear', () => {
    it('应清空所有条目', async () => {
      memoryCache.set('a', { body: '1', contentType: 'text/plain', timestamp: Date.now(), etag: '1', hits: 0 })
      memoryCache.set('b', { body: '2', contentType: 'text/plain', timestamp: Date.now(), etag: '2', hits: 0 })
      const count = await clearAllCache()
      expect(count).toBe(2)
      expect(memoryCache.get('a')).toBeUndefined()
    })
  })

  describe('getStats', () => {
    it('应返回缓存统计', async () => {
      memoryCache.set('test', { body: 'x', contentType: 'text/plain', timestamp: Date.now(), etag: 'abc', hits: 5 })
      const stats = (await getCacheStats())
      expect(stats.mode).toBe('memory')
      expect(stats.size).toBeGreaterThanOrEqual(1)
      expect(stats.totalHits).toBeGreaterThanOrEqual(5)
    })
  })
})

describe('cacheMiddleware', () => {
  const middleware = cacheMiddleware({ skipAuthRoutes: true })

  beforeEach(async () => {
    await clearAllCache()
  })

  describe('非 GET 请求', () => {
    it('POST 应直接 next', async () => {
      const req = createMockReq({ method: 'POST', path: '/api/members' })
      const next = createNextFn()
      await middleware(req, createMockRes(), next)
      expect(next).toHaveBeenCalled()
    })
  })

  describe('认证路由跳过', () => {
    it('/api/auth/login 应跳过缓存', async () => {
      const req = createMockReq({ method: 'GET', path: '/api/auth/login' })
      const next = createNextFn()
      await middleware(req, createMockRes(), next)
      expect(next).toHaveBeenCalled()
    })

    it('/api/admin 应跳过缓存', async () => {
      const req = createMockReq({ method: 'GET', path: '/api/admin/reset-db' })
      const next = createNextFn()
      await middleware(req, createMockRes(), next)
      expect(next).toHaveBeenCalled()
    })
  })

  describe('缓存命中', () => {
    it.each([404, 503, 200])('不缓存失败响应 %i', async code => {
      const res = createMockRes()
      await middleware(createMockReq(), res, jest.fn())
      res.status(code).json({ success: false })
      expect((await getCacheStats()).size).toBe(0)
    })

    it('版本与兼容路径共享键，查询值中的分隔符不与独立参数冲突', async () => {
      const read = async (path: string, query: string) => {
        const res = createMockRes()
        await middleware(createMockReq({ path, url: path + '?' + query }), res, jest.fn())
        return res
      }
      ;(await read('/api/v1/members', 'a=1&b=2')).json({ success: true, data: [] })
      expect((await read('/api/members', 'b=2&a=1')).headers['X-Cache']).toBe('HIT')
      expect((await read('/api/members', 'a=1%26b%3D2')).headers['X-Cache']).toBeUndefined()
    })

    it('读请求晚于写操作完成时不回填旧数据', async () => {
      const stale = createMockRes()
      await middleware(createMockReq(), stale, jest.fn())
      const write = createMockRes()
      cacheInvalidationMiddleware(createMockReq({ method: 'PUT', path: '/api/v1/members/id' }), write, jest.fn())
      write.emit('finish')
      stale.json({ success: true })
      expect((await getCacheStats()).size).toBe(0)
    })
    it('命中时应返回 X-Cache: HIT', async () => {
      const req1 = createMockReq({ method: 'GET', path: '/api/members' })
      const res1 = createMockRes()
      const next1 = createNextFn()
      await middleware(req1, res1, next1)
      // 执行 next 回调以触发 res.json 拦截
      const nextCallback = next1.mock.calls[0]?.[0]
      if (typeof nextCallback === 'function') nextCallback()
      res1.json({ success: true, data: [{ id: 1 }] })

      const req2 = createMockReq({ method: 'GET', path: '/api/members' })
      const res2 = createMockRes()
      const next2 = createNextFn()
      await middleware(req2, res2, next2)

      expect(res2.headers['X-Cache']).toBe('HIT')
    })

    it('ETag 匹配应返回 304', async () => {
      const req1 = createMockReq({ method: 'GET', path: '/api/members' })
      const res1 = createMockRes()
      const next1 = createNextFn()
      await middleware(req1, res1, next1)
      const nextCallback = next1.mock.calls[0]?.[0]
      if (typeof nextCallback === 'function') nextCallback()
      res1.json({ success: true, data: [{ id: 1 }] })

      const etag = res1.headers['ETag']

      const req2 = createMockReq({
        method: 'GET',
        path: '/api/members',
        headers: { 'if-none-match': etag }
      })
      const res2 = createMockRes()
      const next2 = createNextFn()
      await middleware(req2, res2, next2)

      expect(res2.statusCode).toBe(304)
    })
  })

  describe('缓存未命中', () => {
    it('未命中时调用 next，后续 res.json 写入缓存', async () => {
      const req = createMockReq({ method: 'GET', path: '/api/members' })
      const res = createMockRes()
      const next = createNextFn()

      await middleware(req, res, next)
      expect(next).toHaveBeenCalled()

      // 模拟后续中间件返回
      res.json({ success: true, data: [] })

      const entry = memoryCache.get('GET:/api/members')
      expect(entry).toBeDefined()
      expect(JSON.parse(entry!.body)).toEqual({ success: true, data: [] })
      expect(res.headers['X-Cache']).toBe('MISS')
    })
  })
})

describe('cacheInvalidationMiddleware', () => {
  beforeEach(async () => {
    await clearAllCache()
  })

  it('POST 写操作应清除相关 GET 缓存', async () => {
    memoryCache.set('GET:/api/members', { body: '[]', contentType: 'application/json', timestamp: Date.now(), etag: 'abc', hits: 0 })

    const req = createMockReq({ method: 'POST', path: '/api/members' })
    const res = createMockRes()
    const next = createNextFn()

    cacheInvalidationMiddleware(req, res, next)

    expect(next).toHaveBeenCalled()
    expect(memoryCache.get('GET:/api/members')).toBeDefined()
    res.emit('finish')
    expect(memoryCache.get('GET:/api/members')).toBeUndefined()
  })

  it('GET 请求应跳过失效', async () => {
    memoryCache.set('GET:/api/members', { body: '[]', contentType: 'application/json', timestamp: Date.now(), etag: 'abc', hits: 0 })

    const req = createMockReq({ method: 'GET', path: '/api/members' })
    const res = createMockRes()
    const next = createNextFn()

    cacheInvalidationMiddleware(req, res, next)

    expect(next).toHaveBeenCalled()
    expect(memoryCache.get('GET:/api/members')).toBeDefined()
  })
})

describe('setCacheRules', () => {
  beforeEach(async () => {
    await clearAllCache()
  })

  it('私有规则不进入共享缓存', async () => {
    setCacheRules([
      { path: '/api/custom', ttl: 120, public: false }
    ])

    const middleware = cacheMiddleware()
    const req = createMockReq({ method: 'GET', path: '/api/custom' })
    const res = createMockRes()
    const next = createNextFn()

    await middleware(req, res, next)
    expect(next).toHaveBeenCalled()

    res.json({ success: true })
    const entry = memoryCache.get('GET:/api/custom')
    expect(entry).toBeUndefined()
  })
})

it.each(['/api/auth/me', '/api/admin/me'])('never caches mounted private route %s despite public rule', async path => {
  setCacheRules([{ path, public: true, ttl: 30 }])
  const req = createMockReq({ originalUrl: path.replace('/api/', '/api/v1/') + '?a=1', path: path.slice(4) })
  const res = createMockRes()
  await cacheMiddleware({ skipAuthRoutes: true })(req, res, () => res.json({ success: true }))
  expect(memoryCache.get('GET:' + path + '?a=1')).toBeUndefined()
})

it('TTL starts when the handler writes the response', async () => {
  setCacheRules([{ path: '/api/slow', public: true, ttl: 30 }])
  const clock = jest.spyOn(Date, 'now').mockReturnValue(100)
  try {
    const res = createMockRes()
    await cacheMiddleware()(createMockReq({ path: '/api/slow' }), res, () => {
      clock.mockReturnValue(5000)
      res.json({ success: true })
    })
    expect(memoryCache.get('GET:/api/slow')?.timestamp).toBe(5000)
  } finally { clock.mockRestore() }
})
