/**
 * @file 审计日志中间件测试
 * @description 测试 auditLogger 中间件的审计功能
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'

const mockQuery = jest.fn()
const mockLoggerInfo = jest.fn()
const mockLoggerError = jest.fn()

jest.unstable_mockModule('../../src/config/index.js', () => ({
  config: {
    nodeEnv: 'test',
    jwt: { secret: 'test-secret' },
    port: 3000,
    db: { host: 'localhost', port: 3306, user: 'test', password: 'test', database: 'test' },
    cors: { origin: '*' },
    rateLimit: { windowMs: 900000, max: 100 }
  }
}))

jest.unstable_mockModule('../../src/database/pool.js', () => ({
  query: mockQuery
}))

jest.unstable_mockModule('../../src/utils/logger.js', () => ({
  default: {
    info: mockLoggerInfo,
    error: mockLoggerError,
    warn: jest.fn(),
    debug: jest.fn()
  }
}))

jest.unstable_mockModule('uuid', () => ({
  v4: jest.fn(() => 'mock-uuid-1234')
}))

const { auditLogger, cleanupAuditLogs } = await import('../../src/middleware/auditLogger.js')

describe('auditLogger', () => {
  let req: any, res: any, next: any

  beforeEach(() => {
    jest.clearAllMocks()
    req = {
      method: 'POST',
      url: '/api/members',
      headers: {},
      ip: '127.0.0.1',
      get: jest.fn().mockReturnValue('test-agent'),
      user: { id: 'user-1' },
      body: { name: '测试成员', role: 'pilot' },
      params: {}
    }
    res = {
      statusCode: 201,
      json: jest.fn().mockReturnValue({ success: true })
    }
    next = jest.fn()
  })

  it('只记录允许的字段名和枚举状态', () => {
    req.body = { status: 'approved', note: 'private', email: 'private', password: 'private',
      currentPassword: 'private', newPassword: 'private', confirmPassword: 'private', token: 'private',
      secret: 'private', totpCode: 'private', mfaSecret: 'private', refreshToken: 'private' }
    auditLogger(req, res, next)
    res.json({ success: true })
    const details = mockQuery.mock.calls[0][1][5]
    expect(JSON.parse(details)).toMatchObject({ changedFields: ['status', 'note'], status: 'approved' })
    expect(details).not.toContain('private')
  })

  describe('非审计方法跳过', () => {
    it('GET 请求应跳过审计', () => {
      req.method = 'GET'
      auditLogger(req, res, next)
      expect(next).toHaveBeenCalledWith()
    })

    it('HEAD 请求应跳过审计', () => {
      req.method = 'HEAD'
      auditLogger(req, res, next)
      expect(next).toHaveBeenCalledWith()
    })
  })

  describe('非实体路径跳过', () => {
    it('非映射路径应跳过审计', () => {
      req.url = '/api/unknown'
      auditLogger(req, res, next)
      expect(next).toHaveBeenCalledWith()
    })
  })

  describe('审计方法处理', () => {
    it('POST 请求应触发审计', () => {
      auditLogger(req, res, next)
      expect(next).toHaveBeenCalledWith()
    })

    it('PUT 请求应触发审计', () => {
      req.method = 'PUT'
      auditLogger(req, res, next)
      expect(next).toHaveBeenCalledWith()
    })

    it('DELETE 请求应触发审计', () => {
      req.method = 'DELETE'
      auditLogger(req, res, next)
      expect(next).toHaveBeenCalledWith()
    })
  })

  describe('审计日志写入', () => {
    it.each(['/api', '/api/v1'])('挂载在 %s 的同一项写操作应只登记一次且不保存申请正文', async (prefix) => {
      // Express presents a mount-relative URL to middleware. A later child
      // router changes it again before the response is sent.
      req.url = '/applications?view=summary'
      req.originalUrl = prefix + req.url
      req.body = { email: 'applicant@example.test', reason: 'private', note: 'internal' }
      auditLogger(req, res, next)
      req.url = '/'
      await res.json({ success: true, data: { id: 'application-1', email: 'private@example.test' } })
      expect(mockQuery).toHaveBeenCalledTimes(1)
      const params = mockQuery.mock.calls[0][1]
      expect(params[3]).toBe('application')
      expect(params[4]).toBe('application-1')
      expect(params[5]).not.toContain('private')
      const details = JSON.parse(params[5])
      expect(details.path).toBe('/api/applications')
      expect(details).not.toHaveProperty('body')
    })

    it.each([
      ['auth/login', 'login', 'user'], ['auth/logout', 'logout', 'user'],
      ['auth/register', 'register', 'user'], ['auth/refresh', 'refresh', 'user'],
      ['events', 'create', 'event'], ['events/abc/join', 'join', 'event'],
      ['events/abc/leave', 'leave', 'event'], ['fleet', 'create', 'ship'],
      ['settings', 'update', 'setting'], ['admin/clear-cache', 'clear_cache', 'admin'],
      ['admin/reset-db', 'reset_db', 'admin']
    ])('区分 %s 的操作和资源，失败时不采信响应 ID', async (path, action, entity) => {
      req.url = '/api/v1/' + path
      if (path === 'settings') req.method = 'PUT'
      res.statusCode = 403
      auditLogger(req, res, next)
      await res.json({ success: false, data: { id: 'untrusted' } })
      expect(mockQuery).toHaveBeenCalledTimes(1)
      expect(mockQuery.mock.calls[0][1].slice(2, 5)).toEqual([action, entity, null])
    })

    it('成功响应应写入审计日志', async () => {
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true, data: { id: 'm1' } })
      expect(mockQuery).toHaveBeenCalledTimes(1)
      const [sql, params] = mockQuery.mock.calls[0]
      expect(sql).toContain('INSERT INTO activity_logs')
      expect(params[1]).toBe('user-1')
      expect(params[2]).toBe('create')
      expect(params[3]).toBe('member')
    })

    it('失败响应也应写入审计日志', async () => {
      res.statusCode = 400
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: false, error: '验证失败' })
      expect(mockQuery).toHaveBeenCalledTimes(1)
    })

    it('审计日志写入失败不应影响响应', async () => {
      mockQuery.mockRejectedValueOnce(new Error('DB error'))
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      expect(mockLoggerError).toHaveBeenCalled()
    })
  })

  describe('敏感信息脱敏', () => {
    it('认证审计不保留用户名或密码字段', async () => {
      req.body = { username: 'test', password: 'secret123' }
      req.url = '/api/auth'
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      const detailsJson = JSON.parse(mockQuery.mock.calls[0][1][5])
      expect(detailsJson).not.toHaveProperty('body')
    })

    it('普通写操作也不保留用户提供的字段', async () => {
      req.body = { name: 'test', token: 'bearer-xxx' }
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      const detailsJson = JSON.parse(mockQuery.mock.calls[0][1][5])
      expect(detailsJson).not.toHaveProperty('body')
    })
  })

  describe('实体类型识别', () => {
    it('混合大小写的路径使用同一个资源分组并保留原始实体标识', async () => {
      const id = 'ABCD1234-1234-ABCD-1234-ABCD1234ABCD'
      req.originalUrl = '/API/V1/MeMbErS/' + id
      req.route = { path: '/:id' }
      auditLogger(req, res, next)
      await res.json({ success: true })
      expect(mockQuery).toHaveBeenCalledTimes(1)
      const params = mockQuery.mock.calls[0][1]
      expect(params[3]).toBe('member')
      expect(params[4]).toBe(id)
      expect(JSON.parse(params[5]).path).toBe('/api/members/:id')
    })

    it('members 路径应识别为 member', async () => {
      req.url = '/api/members'
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      expect(mockQuery.mock.calls[0][1][3]).toBe('member')
    })

    it('pilots 路径应识别为 pilot', async () => {
      req.url = '/api/pilots'
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      expect(mockQuery.mock.calls[0][1][3]).toBe('pilot')
    })
  })

  describe('操作类型识别', () => {
    it('POST 应识别为 create', async () => {
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      expect(mockQuery.mock.calls[0][1][2]).toBe('create')
    })

    it('DELETE 应识别为 delete', async () => {
      req.method = 'DELETE'
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      expect(mockQuery.mock.calls[0][1][2]).toBe('delete')
    })

    it('密码修改路径应识别为 password_change', async () => {
      req.method = 'PUT'
      req.url = '/api/auth/password'
      auditLogger(req, res, next)
      const wrappedJson = res.json
      await wrappedJson({ success: true })
      expect(mockQuery.mock.calls[0][1][2]).toBe('password_change')
    })
  })
})

describe('cleanupAuditLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('应执行清理查询', async () => {
    mockQuery.mockResolvedValueOnce({ affectedRows: 5 })
    const result = await cleanupAuditLogs()
    expect(result).toBe(5)
    expect(mockQuery).toHaveBeenCalledTimes(1)
    expect(mockQuery.mock.calls[0][0]).toContain('DELETE FROM activity_logs')
  })

  it('清理失败应返回 0', async () => {
    mockQuery.mockRejectedValueOnce(new Error('DB error'))
    const result = await cleanupAuditLogs()
    expect(result).toBe(0)
    expect(mockLoggerError).toHaveBeenCalled()
  })

  it('无记录清理时应返回 0', async () => {
    mockQuery.mockResolvedValueOnce({ affectedRows: 0 })
    const result = await cleanupAuditLogs()
    expect(result).toBe(0)
  })
})
