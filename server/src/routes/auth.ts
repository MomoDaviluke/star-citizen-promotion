import rateLimit from 'express-rate-limit'
import { buildLimiterOptions } from '../middleware/rateLimiters.js'
import { sessions, revokeDevice } from '../services/sessionService.js'
import { manageMfa, requestReset, resetPassword } from '../services/accountSecurity.js'
import { recordSecurityAudit } from '../middleware/auditLogger.js'
/**
 * @file 认证路由
 * @description 用户注册、登录和令牌管理
 * @module server/routes/auth
 */

import { Router, Request, Response, NextFunction, type CookieOptions } from 'express'
import { body } from 'express-validator'
import { ApiError } from '../middleware/errorHandler.js'
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js'
import { validate } from '../middleware/validator.js'
import { disconnectDeviceSessions, disconnectUserSessions } from '../websocket.js'
import { COOKIE_OPTIONS } from '../config/index.js'
import {
  revokeUserSessions,
  registerUser,
  loginUser,
  getUserById,
  updateUserProfile,
  changePassword,
  refreshUserToken
} from '../services/authService.js'

const router = Router()
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})
const authLimiter = rateLimit(buildLimiterOptions({
  prefix: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: '登录尝试过于频繁，请 15 分钟后再试' },
  standardHeaders: true,
  legacyHeaders: false
}))
const refreshLimiter = rateLimit(buildLimiterOptions({
  prefix: 'refresh',
  windowMs: 60 * 60 * 1000, // 1 小时
  max: 60,
  message: { error: '令牌刷新过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
}))
const securityLimiter = rateLimit(buildLimiterOptions({ prefix: 'account-security', windowMs: 60000, max: 10 }))
const readLimiter = rateLimit(buildLimiterOptions({ prefix: 'auth-read', windowMs: 60000, max: 60 }))
const writeLimiter = rateLimit(buildLimiterOptions({ prefix: 'auth-write', windowMs: 60000, max: 20 }))
const refreshOptions = { ...COOKIE_OPTIONS, path: '/api/v1/auth/refresh', maxAge: 7 * 86400000 }

function setPair(res: Response, pair: { token: string; refreshToken: string }, basePath: string) {
  res.cookie('auth_token', pair.token, COOKIE_OPTIONS)
  res.cookie('refresh_token', pair.refreshToken, { ...refreshOptions, path: basePath === '/api/auth' ? '/api/auth/refresh' : refreshOptions.path })
}

function clearPair(res: Response) {
  const options: CookieOptions = { ...COOKIE_OPTIONS }
  delete options.maxAge
  res.clearCookie('auth_token', options)
  res.clearCookie('refresh_token', { ...options, path: refreshOptions.path })
  res.clearCookie('refresh_token', { ...options, path: '/api/auth/refresh' })
}

const registerValidation = [
  body('username')
    .trim()
    .isLength({ min: 3, max: 20 })
    .withMessage('用户名长度需在 3-20 个字符之间')
    .matches(/^[a-zA-Z0-9_\u4e00-\u9fa5]+$/)
    .withMessage('用户名只能包含字母、数字、下划线和中文'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('请输入有效的邮箱地址')
    .normalizeEmail(),
  body('password')
    .isString().isLength({ min: 8 })
    .withMessage('密码长度至少 8 个字符')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('密码需包含大小写字母和数字')
]

const loginValidation = [
  body('email').trim().isEmail().withMessage('请输入有效的邮箱地址').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('请输入密码')
]

router.post('/register', authLimiter, validate(registerValidation), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await registerUser(req.body, req.get('user-agent'))
    setPair(res, result, req.baseUrl)
    res.status(201).json({ success: true, message: '注册成功', data: { user: result.user } })
  } catch (error) {
    next(error)
  }
})

router.post('/login', authLimiter, validate(loginValidation), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body as { email: string; password: string }
    const result = await loginUser(email, password, req.body.totpCode, req.get('user-agent'))
    setPair(res, result, req.baseUrl)
    res.json({ success: true, message: '登录成功', data: { user: result.user } })
  } catch (error) {
    next(error)
  }
})

router.get('/me', readLimiter, authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await getUserById(req.user!.id)
    if (!user) throw ApiError.notFound('用户不存在')
    res.json({ success: true, data: user })
  } catch (error) {
    next(error)
  }
})

router.put(
  '/profile',
  writeLimiter,
  authenticate,
  validate([
    body('username').optional().trim().isLength({ min: 3, max: 20 }).withMessage('用户名长度需在 3-20 个字符之间'),
    // 缺省保留原头像，明确传 null 表示移除；空字符串不是有效的 URL。
    body('avatar').optional({ values: 'null' }).trim().isURL().withMessage('头像必须是有效的 URL')
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updatedUser = await updateUserProfile(req.user!.id, req.body)
      res.json({ success: true, message: '资料更新成功', data: updatedUser })
    } catch (error) {
      next(error)
    }
  }
)

router.put(
  '/password',
  writeLimiter,
  authenticate,
  validate([
    body('currentPassword').isString().notEmpty().withMessage('请输入当前密码'),
    body('newPassword')
      .isString().isLength({ min: 8 }).withMessage('新密码长度至少 8 个字符')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('新密码需包含大小写字母和数字')
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string }
      const result = await changePassword(req.user!.id, currentPassword, newPassword, req.get('user-agent'))
      setPair(res, result, req.baseUrl)
      await disconnectUserSessions(req.user!.id)
      res.json({ success: true, message: '密码修改成功' })
    } catch (error) {
      next(error)
    }
  }
)

router.post('/refresh', refreshLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies?.refresh_token
    if (!token) throw ApiError.unauthorized('缺少认证令牌')

    const result = await refreshUserToken(token, req.get('user-agent'))
    if ('concurrent' in result) {
      res.status(409).json({ success: false, code: 'CONCURRENT_REFRESH', error: '会话正在刷新，请稍后重试' })
      return
    }
    if ('reuse' in result) {
      await recordSecurityAudit(result.reuse, 'refresh_token_reuse_detected')
      await disconnectUserSessions(result.reuse)
      throw ApiError.unauthorized()
    }
    setPair(res, result, req.baseUrl)
    res.json({ success: true, message: '令牌刷新成功', data: { refreshed: true } })
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) clearPair(res)
    next(error)
  }
})

router.post('/logout', writeLimiter, authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await revokeUserSessions(req.user!.id)
    await disconnectUserSessions(req.user!.id)
    clearPair(res)
    res.json({ success: true, message: '登出成功' })
  } catch (error) {
    next(error)
  }
})

router.get('/sessions', readLimiter, authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json({ success: true, data: await sessions(req.user!.id, req.user!.sessionId) })
  } catch (error) { next(error) }
})

router.delete('/sessions/:id', writeLimiter, authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await revokeDevice(req.user!.id, String(req.params.id), req.user!.sessionId)
    await disconnectDeviceSessions(req.user!.id, result.revokedIds, result.tokenFamily)
    if (result.revokedCurrent) clearPair(res)
    res.json({ success: true })
  } catch (error) { next(error) }
})

router.post('/password-reset', securityLimiter, validate([body('email').trim().isEmail().normalizeEmail()]), async (req, res, next) => {
  try {
    await requestReset(req.body.email)
    res.json({ success: true, message: '若邮箱已注册，将收到重置邮件' })
  } catch (error) { next(error) }
})

router.post('/password-reset/:token', securityLimiter, validate([
  body('password').customSanitizer((value, { req }) => value ?? req.body?.newPassword)
    .isString().isLength({ min: 8, max: 72 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('密码需至少 8 位，包含大小写字母和数字')
]), async (req, res, next) => {
  try {
    const id = await resetPassword(String(req.params.token), req.body.password)
    await disconnectUserSessions(id)
    clearPair(res)
    res.json({ success: true })
  } catch (error) { next(error) }
})

for (const action of ['setup', 'verify', 'disable'] as const) {
  router.post('/mfa/' + action, securityLimiter, authenticate, async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await manageMfa(req.user!.id, action, req.body?.totpCode ?? req.body?.code, req.body?.currentPassword ?? req.body?.password)
      res.set('Cache-Control', 'no-store').json({ success: true, data })
    } catch (error) { next(error) }
  })
}

export default router
