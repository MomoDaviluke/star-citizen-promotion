/**
 * @file Redis 客户端单元测试
 * @description 测试 cacheSet/cacheGet 的序列化、JSON 容错与 closeRedis 单例重置逻辑
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'

jest.unstable_mockModule('ioredis', () => {
  class MockRedis {
    constructor(_url, public options) {}
    on = jest.fn()
    set = jest.fn(async () => 'OK')
    get = jest.fn(async () => null)
    eval = jest.fn(async () => 1)
    quit = jest.fn(async () => 'OK')
  }
  return { Redis: MockRedis }
})

const { getRedis, getRedisClient, cacheSet, cacheGet, closeRedis } = await import('../../../src/services/ai/redisClient.ts')

describe('redisClient', () => {
  // 模块级 _client 单例跨用例共享，每个用例前重置连接
  beforeEach(async () => {
    await closeRedis()
    jest.clearAllMocks()
  })

  describe('cacheSet', () => {
    it('应序列化 value 并按 ttl 写入', async () => {
      const client = getRedis()

      await cacheSet('k:1', { name: '舰队' }, 300)

      expect(client.set).toHaveBeenCalledWith('k:1', '{"name":"舰队"}', 'EX', 300)
    })

    it('未显式传 ttl 时使用默认缓存时长', async () => {
      const client = getRedis()

      await cacheSet('k:2', 'v')

      expect(client.set).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        'EX',
        expect.any(Number)
      )
    })
  })

  describe('cacheGet', () => {
    it('命中时返回解析后的对象', async () => {
      const client = getRedis()
      client.get.mockResolvedValue('{"ok":true}')

      const result = await cacheGet('k:1')

      expect(result).toEqual({ ok: true })
    })

    it('未命中（get 返回 null）时返回 null', async () => {
      const client = getRedis()
      client.get.mockResolvedValue(null)

      const result = await cacheGet('k:miss')

      expect(result).toBeNull()
    })

    it('缓存内容为非法 JSON 时容错返回 null', async () => {
      const client = getRedis()
      client.get.mockResolvedValue('not-json{{{')

      const result = await cacheGet('k:bad')

      expect(result).toBeNull()
    })
  })

  it('会话存储通过单键原子比较提交，冲突返回 false 而不是覆盖', async () => {
    const client = getRedis()
    const sessions = getRedisClient()
    expect(await sessions.compareAndSet('recruiter:test', 'before', 'after', 86400)).toBe(true)
    expect(client.eval).toHaveBeenCalledWith(
      expect.any(String), 1, 'recruiter:test', 'before', 'after', 86400
    )
    client.eval.mockResolvedValueOnce(0)
    expect(await sessions.compareAndSet('recruiter:test', 'stale', 'ignored', 86400)).toBe(false)
    expect(client.set).not.toHaveBeenCalled()
  })

  describe('closeRedis', () => {
    it('应调用 quit 关闭连接并重置单例为可重建', async () => {
      const first = getRedis()

      await closeRedis()

      expect(first.quit).toHaveBeenCalledTimes(1)

      const second = getRedis()
      expect(second).not.toBe(first)
    })
  })
})
it('断连后共享熔断，拒绝缓存与会话操作并快速降级', async () => {
  const { getRedisCircuitState, resetRedisCircuit } = await import('../../../src/services/ai/redisClient.js')
  const client = getRedis()
  expect(client.options).toMatchObject({
    connectTimeout: 2000, commandTimeout: 2000, maxRetriesPerRequest: 1, enableOfflineQueue: false
  })
  client.get.mockRejectedValue(new Error('offline'))
  for (let i = 0; i < 5; i++) await expect(cacheGet('k')).rejects.toThrow('offline')
  expect(getRedisCircuitState()).toBe('OPEN')
  const session = getRedisClient()
  const start = performance.now()
  for (const call of [cacheGet('k'), cacheSet('k', 1), session.get('k'), session.set('k', 'v', 'EX', 1), session.compareAndSet('k', 'v', 'w', 1)]) {
    await expect(call).rejects.toMatchObject({ name: 'CircuitOpenError' })
  }
  expect(performance.now() - start).toBeLessThan(50)
  expect(client.get).toHaveBeenCalledTimes(5)
  expect(client.set).not.toHaveBeenCalled()
  expect(client.eval).not.toHaveBeenCalled()
  const { createApp } = await import('../../../src/app.js')
  const request = (await import('supertest')).default
  const { app } = createApp()
  const started = performance.now()
  await request(app).post('/api/v1/ai/recruiter/session').expect(503, { error: '会话服务暂时不可用，请稍后重试' })
  expect(performance.now() - started).toBeLessThan(200)
  resetRedisCircuit()
  expect(getRedisCircuitState()).toBe('CLOSED')
  client.set.mockRejectedValueOnce(new Error('offline'))
  await request(app).post('/api/v1/ai/recruiter/session').expect(503, { error: '会话服务暂时不可用，请稍后重试' })
})
