/**
 * @file 入队申请路由测试
 * @description 测试 /api/applications 路由的 CRUD 和审核操作
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'
import request from 'supertest'
import express from 'express'

const mockGetApplications = jest.fn()
const mockGetApplicationById = jest.fn()
const mockGetApplicationByReceipt = jest.fn()
const mockSubmitApplication = jest.fn()
const mockUpdateApplicationStatus = jest.fn()
const mockDeleteApplication = jest.fn()

jest.unstable_mockModule('../../src/services/applicationService.js', () => ({
  getApplications: mockGetApplications,
  getApplicationById: mockGetApplicationById,
  getApplicationByReceipt: mockGetApplicationByReceipt,
  submitApplication: mockSubmitApplication,
  updateApplicationStatus: mockUpdateApplicationStatus,
  deleteApplication: mockDeleteApplication
}))

jest.unstable_mockModule('../../src/middleware/auth.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    const token = req.headers.authorization?.replace('Bearer ', '')
    if (!token) return next({ statusCode: 401, message: '缺少认证令牌' })
    req.user = { id: 'user-1', role: 'admin', email: 'admin@test.com' }
    next()
  },
  requirePermission: () => (_req: any, _res: any, next: any) => next(),
  optionalAuth: (req: any, _res: any, next: any) => {
    const token = req.headers.authorization?.replace('Bearer ', '')
    if (token) {
      req.user = { id: 'user-1', role: 'member', email: 'member@test.com' }
    }
    if (token === 'admin-token') req.user.role = 'admin'
    next()
  },
  AuthenticatedRequest: {} as any
}))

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

const { default: applicationsRouter } = await import('../../src/routes/applications.js')

function createApp() {
  const app = express()
  app.use(express.json())
  app.use('/api/applications', applicationsRouter)
  app.use((err: any, _req: any, res: any, _next: any) => {
    res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || '服务器内部错误'
    })
  })
  return app
}

describe('GET /api/applications', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('管理员应能获取申请列表', async () => {
    mockGetApplications.mockResolvedValueOnce({
      applications: [{ id: 'a1', name: 'Test', email: 'test@test.com', status: 'pending' }],
      pagination: { total: 1, limit: 50, offset: 0, hasMore: false }
    })

    const res = await request(app)
      .get('/api/applications')
      .set('Authorization', 'Bearer valid-token')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.pagination.total).toBe(1)
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app).get('/api/applications')

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
  })

  it('应支持 status 筛选参数', async () => {
    mockGetApplications.mockResolvedValueOnce({
      applications: [],
      pagination: { total: 0, limit: 50, offset: 0, hasMore: false }
    })

    const res = await request(app)
      .post('/api/applications/search')
      .send({ status: 'approved', page: 2, limit: 20, search: 'Alice' })
      .set('Authorization', 'Bearer valid-token')

    expect(res.status).toBe(200)
    expect(mockGetApplications).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'approved', search: 'Alice', limit: 20, offset: 20 })
    )
  })
})

describe('GET /api/applications/:id', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('普通账号即使邮箱匹配也不按 ID 提供状态，要求持有回执', async () => {
    const res = await request(app).get('/api/applications/a1').set('Authorization', 'Bearer valid-token')
    expect(res.status).toBe(403)
    expect(res.headers['cache-control']).toMatch(/no-store/)
    expect(mockGetApplicationById).not.toHaveBeenCalled()
  })

  it('管理员仍可查看完整审核信息', async () => {
    const record = { id: 'a1', status: 'pending', note: 'internal', reviewer_name: 'admin' }
    mockGetApplicationById.mockResolvedValueOnce(record)
    const res = await request(app).get('/api/applications/a1').set('Authorization', 'Bearer admin-token')
    expect(res.body.data).toEqual(record)
    expect(res.headers['cache-control']).toMatch(/no-store/)
  })

  it('未登录时不按 ID 查询申请', async () => {
    const res = await request(app).get('/api/applications/a1')
    expect(res.status).toBe(401)
    expect(mockGetApplicationById).not.toHaveBeenCalled()
  })

  it('其他账号无法读取申请', async () => {
    const res = await request(app).get('/api/applications/a1').set('Authorization', 'Bearer valid-token')
    expect(res.status).toBe(403)
  })

  it('不存在的 ID 应返回 404', async () => {
    mockGetApplicationById.mockResolvedValueOnce(null)

    const res = await request(app).get('/api/applications/nonexistent').set('Authorization', 'Bearer admin-token')

    expect(res.status).toBe(404)
    expect(res.body.success).toBe(false)
  })
})

describe('POST /api/applications/status', () => {
  const receipt = 'a'.repeat(64)
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('公开查询仅返回状态和提交时间', async () => {
    mockGetApplicationByReceipt.mockResolvedValueOnce({
      id: 'a1', name: 'Test', email: 'test@test.com', status: 'pending',
      created_at: '2026-08-24T00:00:00Z', note: 'internal', discord: 'private'
    })

    const res = await request(app).post('/api/applications/status').send({ receipt })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data).toEqual({ status: 'pending', created_at: '2026-08-24T00:00:00Z' })
    expect(res.headers['cache-control']).toMatch(/no-store/)
    expect(mockGetApplicationByReceipt).toHaveBeenCalledWith(receipt)
  })

  it('未找到申请应返回 data 为 null', async () => {
    mockGetApplicationByReceipt.mockResolvedValueOnce(null)

    const res = await request(app).post('/api/applications/status').send({ receipt })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data).toBeNull()
  })

  it('旧版邮箱查询不区分是否存在、统一停止且不访问数据库', async () => {
    for (const email of ['former@example.invalid', 'not-an-email']) {
      const res = await request(app).get('/api/applications/by-email/' + email)
      expect(res.status).toBe(410)
      expect(res.headers['cache-control']).toMatch(/no-store/)
      expect(JSON.stringify(res.body)).not.toContain(email)
    }
    expect(mockGetApplicationByReceipt).not.toHaveBeenCalled()
  })

  it.each(['', 'x'.repeat(64), ['a'.repeat(64)], 'a'.repeat(63)])('无效回执拒绝查询 %j', async value => {
    const res = await request(app).post('/api/applications/status').send({ receipt: value })
    expect(mockGetApplicationByReceipt).not.toHaveBeenCalled()

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })
})

describe('POST /api/applications', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('有效数据应提交成功并返回 201', async () => {
    mockSubmitApplication.mockResolvedValueOnce({
      id: 'a-new', status: 'pending', receipt: 'd'.repeat(64), created_at: '2025-01-01T00:00:00Z'
    })

    const res = await request(app)
      .post('/api/applications')
      .send({ name: '新成员', email: 'new@test.com' })

    expect(res.status).toBe(201)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toBe('申请提交成功，我们将尽快审核')
    expect(res.body.data.id).toBe('a-new')
    expect(res.body.data.receipt).toBe('d'.repeat(64))
    expect(res.headers['cache-control']).toMatch(/no-store/)
    expect(res.body.data.createdAt).toBe('2025-01-01T00:00:00Z')
  })

  it.each([{ email: 'e@' + 'a'.repeat(50) + '.' + 'b'.repeat(50) + '.com' }, { availability: 'a'.repeat(51) }])('数据库长度限制应在提交前阻断 %j', async input => {
    const res = await request(app).post('/api/applications').send({ name: 'QA', email: 'qa@example.invalid', ...input })
    expect(res.status).toBe(400)
    expect(mockSubmitApplication).not.toHaveBeenCalled()
  })

  it('缺少姓名应返回 400', async () => {
    const res = await request(app)
      .post('/api/applications')
      .send({ email: 'test@test.com' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })

  it('无效邮箱应返回 400', async () => {
    const res = await request(app)
      .post('/api/applications')
      .send({ name: 'Test', email: 'invalid-email' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })
})

describe('PUT /api/applications/:id/status', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('管理员应能更新申请状态', async () => {
    mockUpdateApplicationStatus.mockResolvedValueOnce({
      id: 'a1', status: 'approved', name: 'Test'
    })

    const res = await request(app)
      .put('/api/applications/a1/status')
      .set('Authorization', 'Bearer valid-token')
      .send({ status: 'approved' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toBe('申请状态更新成功')
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app)
      .put('/api/applications/a1/status')
      .send({ status: 'approved' })

    expect(res.status).toBe(401)
  })

  it('无效状态值应返回 400', async () => {
    const res = await request(app)
      .put('/api/applications/a1/status')
      .set('Authorization', 'Bearer valid-token')
      .send({ status: 'invalid_status' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })
})

describe('DELETE /api/applications/:id', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('管理员应能删除申请', async () => {
    mockDeleteApplication.mockResolvedValueOnce(undefined)

    const res = await request(app)
      .delete('/api/applications/a1')
      .set('Authorization', 'Bearer valid-token')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toBe('申请删除成功')
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app).delete('/api/applications/a1')

    expect(res.status).toBe(401)
  })
})

it('limits submissions and receipt lookups independently per IP', async () => {
  const app = createApp()
  app.set('trust proxy', 1)
  for (const [path, max] of [['', 10], ['/status', 30]] as const) {
    const post = () => request(app).post('/api/applications' + path).set('X-Forwarded-For', '192.0.2.50').send({})
    for (let i = 0; i < max; i++) expect((await post()).status).not.toBe(429)
    await post().expect(429)
  }
})
