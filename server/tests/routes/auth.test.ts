import cookieParser from 'cookie-parser'
/**
 * @file 认证路由测试
 * @description 测试 /api/auth 路由的注册、登录、令牌管理等功能
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'
import request from 'supertest'
import express from 'express'

jest.unstable_mockModule('../../src/services/accountSecurity.js', () => ({
  requestReset: jest.fn(), resetPassword: jest.fn(async () => 'user-1'), manageMfa: jest.fn()
}))
const mockRevoke = jest.fn()
const mockRegisterUser = jest.fn()
const mockLoginUser = jest.fn()
const mockGetUserById = jest.fn()
const mockUpdateUserProfile = jest.fn()
const mockChangePassword = jest.fn()
const mockRefreshUserToken = jest.fn()

const inspectAuthPolicy = jest.fn((_req: any, _res: any, next: any) => next())
const inspectRefreshPolicy = jest.fn((_req: any, _res: any, next: any) => next())
jest.unstable_mockModule('../../src/middleware/rateLimiters.js', () => ({
  buildLimiterOptions: ({ prefix }: { prefix: string }) => ({ prefix })
}))
jest.unstable_mockModule('express-rate-limit', () => ({
  default: ({ prefix }: { prefix: string }) => prefix === 'refresh' ? inspectRefreshPolicy : inspectAuthPolicy
}))

jest.unstable_mockModule('../../src/services/authService.js', () => ({
  revokeUserSessions: mockRevoke,
  registerUser: mockRegisterUser,
  loginUser: mockLoginUser,
  getUserById: mockGetUserById,
  updateUserProfile: mockUpdateUserProfile,
  changePassword: mockChangePassword,
  refreshUserToken: mockRefreshUserToken
}))

jest.unstable_mockModule('../../src/middleware/auth.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    const token = req.headers.authorization?.replace('Bearer ', '')
    if (!token) {
      return next({ statusCode: 401, message: '缺少认证令牌' })
    }
    if (token === 'invalid') {
      return next({ statusCode: 401, message: '无效的认证令牌' })
    }
    req.user = { id: 'user-1', role: 'admin' }
    next()
  },
  requireAdmin: (req: any, _res: any, next: any) => next(),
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
  },
  COOKIE_OPTIONS: { httpOnly: true, secure: false, sameSite: 'lax' }
}))

const { default: authRouter } = await import('../../src/routes/auth.js')

describe.each(['/api/auth', '/api/v1/auth'])('认证策略 @ %s', (prefix) => {
  it('普通请求在校验前经过正确的共享策略', async () => {
    const app = express()
    app.use(express.json())
    app.use(prefix, authRouter)
    app.use((_error: any, _req: any, res: any, _next: any) => res.sendStatus(400))
    inspectAuthPolicy.mockClear()
    inspectRefreshPolicy.mockClear()
    await request(app).post(prefix + '/login').send({})
    await request(app).post(prefix + '/register').send({})
    await request(app).post(prefix + '/refresh').send({})
    await request(app).get(prefix + '/me')
    expect(inspectAuthPolicy).toHaveBeenCalledTimes(3)
    expect(inspectRefreshPolicy).toHaveBeenCalledTimes(1)
  })
})

function createApp() {
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/auth', authRouter)
  app.use((err: any, _req: any, res: any, _next: any) => {
    res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || '服务器内部错误'
    })
  })
  return app
}

describe('POST /api/auth/register', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('有效数据应注册成功并返回 201', async () => {
    mockRegisterUser.mockResolvedValueOnce({
      token: 'jwt-token-123',
      user: { id: 'u1', username: 'testuser', email: 'test@example.com' }
    })

    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'testuser', email: 'test@example.com', password: 'Test1234' })

    expect(res.status).toBe(201)
    expect(res.body.success).toBe(true)
    expect(res.body.data).not.toHaveProperty('token')
    expect(res.headers['set-cookie'][0]).toContain('auth_token=jwt-token-123')
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly')
    expect(mockRegisterUser).toHaveBeenCalledTimes(1)
  })

  it('用户名过短应返回 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'ab', email: 'test@example.com', password: 'Test1234' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })

  it('密码过短应返回 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'testuser', email: 'test@example.com', password: 'short' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })

  it('无效邮箱应返回 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'testuser', email: 'invalid', password: 'Test1234' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })

  it('缺少必填字段应返回 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'testuser' })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })
})

describe('POST /api/auth/login', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('有效凭证应登录成功', async () => {
    mockLoginUser.mockResolvedValueOnce({
      refreshToken: 'opaque',
      token: 'jwt-token-456',
      user: { id: 'u1', email: 'test@example.com' }
    })

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'Test1234' })

    expect(res.status).toBe(200)
    expect(res.headers['set-cookie'][1]).toContain('Path=/api/auth/refresh')
    expect(res.body.success).toBe(true)
    expect(res.body.data).not.toHaveProperty('token')
    expect(res.headers['set-cookie'][0]).toContain('auth_token=jwt-token-456')
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly')
  })

  it('无效凭证应返回错误', async () => {
    mockLoginUser.mockRejectedValueOnce({ statusCode: 401, message: '邮箱或密码错误' })

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'wrong@example.com', password: 'WrongPass1' })

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
  })

  it('缺少邮箱应返回 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'Test1234' })

    expect(res.status).toBe(400)
  })

  it('无效邮箱格式应返回 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'Test1234' })

    expect(res.status).toBe(400)
  })
})

describe('GET /api/auth/me', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('有效令牌应返回用户信息', async () => {
    mockGetUserById.mockResolvedValueOnce({
      id: 'user-1',
      username: 'testuser',
      email: 'test@example.com',
      role: 'admin'
    })

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer valid-token')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.username).toBe('testuser')
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app).get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
  })

  it('用户不存在应返回 404', async () => {
    mockGetUserById.mockResolvedValueOnce(null)

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer valid-token')

    expect(res.status).toBe(404)
    expect(res.body.success).toBe(false)
  })
})

describe('PUT /api/auth/profile', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('有效数据应更新成功', async () => {
    mockUpdateUserProfile.mockResolvedValueOnce({
      id: 'user-1',
      username: 'newname',
      email: 'test@example.com'
    })

    const res = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', 'Bearer valid-token')
      .send({ username: 'newname' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.username).toBe('newname')
    expect(mockUpdateUserProfile).toHaveBeenCalledWith('user-1', { username: 'newname' })
  })

  it('允许明确用 null 移除头像', async () => {
    mockUpdateUserProfile.mockResolvedValueOnce({ id: 'user-1', avatar: null })
    const res = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', 'Bearer valid-token')
      .send({ avatar: null })

    expect(res.status).toBe(200)
    expect(mockUpdateUserProfile).toHaveBeenCalledWith('user-1', { avatar: null })
    expect(res.body.data.avatar).toBeNull()
  })

  it.each(['', 'not-a-url'])('头像为无效字符串 %j 时仍拒绝更新', async (avatar) => {
    const res = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', 'Bearer valid-token')
      .send({ avatar })

    expect(res.status).toBe(400)
    expect(mockUpdateUserProfile).not.toHaveBeenCalled()
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app)
      .put('/api/auth/profile')
      .send({ username: 'newname' })

    expect(res.status).toBe(401)
  })

  it('用户名过短应返回 400', async () => {
    const res = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', 'Bearer valid-token')
      .send({ username: 'ab' })

    expect(res.status).toBe(400)
  })
})

describe('PUT /api/auth/password', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('正确密码应修改成功', async () => {
    mockChangePassword.mockResolvedValueOnce({ token: 'rotated' })

    const res = await request(app)
      .put('/api/auth/password')
      .set('Authorization', 'Bearer valid-token')
      .send({ currentPassword: 'OldPass1', newPassword: 'NewPass123' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toBe('密码修改成功')
    expect(res.headers['set-cookie'][0]).toMatch(/auth_token=rotated.*HttpOnly/)
  })

  it('错误当前密码应返回错误', async () => {
    mockChangePassword.mockRejectedValueOnce({ statusCode: 401, message: '当前密码错误' })

    const res = await request(app)
      .put('/api/auth/password')
      .set('Authorization', 'Bearer valid-token')
      .send({ currentPassword: 'WrongPass1', newPassword: 'NewPass123' })

    expect(res.status).toBe(401)
  })

  it('新密码过短应返回 400', async () => {
    const res = await request(app)
      .put('/api/auth/password')
      .set('Authorization', 'Bearer valid-token')
      .send({ currentPassword: 'OldPass1', newPassword: 'short' })

    expect(res.status).toBe(400)
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app)
      .put('/api/auth/password')
      .send({ currentPassword: 'OldPass1', newPassword: 'NewPass123' })

    expect(res.status).toBe(401)
  })
})

describe('POST /api/auth/refresh', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('有效令牌应刷新成功', async () => {
    mockRefreshUserToken.mockResolvedValueOnce({
      token: 'new-jwt-token',
      user: { id: 'user-1', email: 'test@example.com' }
    })

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', 'refresh_token=opaque')
      .send({})

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data).not.toHaveProperty('token')
    expect(res.headers['set-cookie'][0]).toContain('auth_token=new-jwt-token')
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly')
    expect(res.body.data).toEqual({ refreshed: true })
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app)
      .post('/api/auth/refresh')
      .send({})

    expect(res.status).toBe(401)
    expect(res.body.success).toBe(false)
  })
})

describe('POST /api/auth/logout', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('应成功登出', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', 'Bearer valid-token')

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toBe('登出成功')
    expect(mockRevoke).toHaveBeenCalledWith('user-1')
    expect(res.headers['set-cookie'][0]).toContain('auth_token=;')
  })

  it('无令牌应返回 401', async () => {
    const res = await request(app).post('/api/auth/logout')

    expect(res.status).toBe(401)
  })
})

describe('POST /api/auth/password-reset', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('请求密码重置应返回 200', async () => {
    const res = await request(app)
      .post('/api/auth/password-reset')
      .send({ email: 'test@example.com' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
  })

  it('无需认证即可请求（未登录用户也能调用）', async () => {
    const res = await request(app)
      .post('/api/auth/password-reset')
      .send({ email: 'forgot@example.com' })

    expect(res.status).toBe(200)
  })
})

describe('POST /api/auth/password-reset/:token', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('使用重置令牌应返回 200', async () => {
    const res = await request(app)
      .post('/api/auth/password-reset/some-token')
      .send({ newPassword: 'NewPass123' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
  })
})
