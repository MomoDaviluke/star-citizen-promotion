import { validateSchema } from '../contracts/validateSchema.js'
import { schemas } from '../contracts/schemas.js'
import { applications } from '../observability/metrics.js'
import { permissionsFor } from '../config/permissions.js'
/**
 * @file 申请路由
 * @description 入队申请管理
 * @module server/routes/applications
 */

import rateLimit from 'express-rate-limit'
import { buildLimiterOptions } from '../middleware/rateLimiters.js'
import { Router, Request, Response, NextFunction } from 'express'
import { body, param } from 'express-validator'
import { ApiError } from '../middleware/errorHandler.js'
import { authenticate, requirePermission, optionalAuth, AuthenticatedRequest } from '../middleware/auth.js'
import { paginate, PaginatedRequest } from '../middleware/pagination.js'
import { validate } from '../middleware/validator.js'
import {
  getApplications,
  getApplicationById,
  getApplicationByReceipt,
  submitApplication,
  updateApplicationStatus,
  deleteApplication
} from '../services/applicationService.js'

const router = Router()
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})

router.get('/', authenticate, requirePermission('applications:read'), paginate(50, 200), listApplications)
// 搜索词可能含申请人邮箱，避免写进访问日志中的 URL。
router.post('/search', authenticate, requirePermission('applications:read'), paginate(50, 200, 'body'), listApplications)

async function listApplications(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const status = req.method === 'POST' ? req.body?.status : req.query.status
    const search = req.method === 'POST' ? req.body?.search : undefined
    if (status !== undefined && (typeof status !== 'string' || !['pending', 'approved', 'rejected', ''].includes(status))) {
      throw ApiError.badRequest('申请状态无效')
    }
    if (search !== undefined && (typeof search !== 'string' || search.length > 100)) {
      throw ApiError.badRequest('搜索词最多 100 个字符')
    }
    const { limit, offset } = (req as PaginatedRequest).pagination

    const result = await getApplications({ status, search: search?.trim(), limit, offset })

    res.set('Cache-Control', 'no-store')
    res.json({
      success: true,
      data: result.applications,
      pagination: result.pagination
    })
  } catch (error) {
    next(error)
  }
}

router.get(
  '/:id',
  validate([param('id').notEmpty().withMessage('申请 ID 不能为空')]),
  optionalAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.set('Cache-Control', 'private, no-store')
      if (!req.user) throw ApiError.unauthorized('请先登录后查看申请')
      if (!permissionsFor(req.user.role).includes('applications:read')) throw ApiError.forbidden('请使用申请回执查询进度')
      const application = await getApplicationById(req.params.id as string)
      if (!application) throw ApiError.notFound('申请不存在')
      res.json({ success: true, data: application })
    } catch (error) {
      next(error)
    }
  }
)

// Old clients get the same instructions regardless of whether that address applied.
router.get('/by-email/:email', (_req: Request, res: Response) => {
  res.status(410).json({ success: false, error: '已改用申请回执。没有回执请联系招募组，无需重新提交。' })
})

router.post('/status', rateLimit(buildLimiterOptions({ prefix: 'status', windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false })), validateSchema(schemas.Receipt, '请输入完整的 64 位申请回执'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const application = await getApplicationByReceipt(req.body.receipt)
    const data = application ? { status: application.status, created_at: application.created_at } : null
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
})

router.post(
  '/',
  rateLimit(buildLimiterOptions({ prefix: 'apply', windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false })),
  optionalAuth,
  validate([
    body('name').trim().notEmpty().withMessage('姓名不能为空').isLength({ max: 50 }).withMessage('姓名长度不能超过 50 个字符'),
    body('email').isString().bail().trim().isEmail().withMessage('请输入有效的邮箱地址').normalizeEmail().isLength({ max: 100 }).withMessage('邮箱长度不能超过 100 个字符'),
    body('discord').optional().trim().isLength({ max: 50 }),
    body('experience').optional().trim().isLength({ max: 500 }).withMessage('经验描述不能超过 500 个字符'),
    body('availability').optional().trim().isLength({ max: 50 }).withMessage('可用时间不能超过 50 个字符'),
    body('reason').optional().trim().isLength({ max: 500 }).withMessage('加入原因不能超过 500 个字符')
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const newApplication = await submitApplication(req.body)
      applications.inc()
      res.status(201).json({
        success: true,
        message: '申请提交成功，我们将尽快审核',
        data: {
          id: newApplication.id, status: newApplication.status,
          createdAt: newApplication.created_at, receipt: newApplication.receipt
        }
      })
    } catch (error) {
      next(error)
    }
  }
)

router.put(
  '/:id/status',
  authenticate,
  requirePermission('applications:review'),
  validate([
    param('id').notEmpty().withMessage('申请 ID 不能为空'),
    body('status').isIn(['pending', 'approved', 'rejected']).withMessage('状态值无效'),
    body('note').optional().trim()
  ]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { status, note } = req.body as { status: string; note?: string }
      const updatedApplication = await updateApplicationStatus(req.params.id as string, status, req.user!.id, note)
      res.json({ success: true, message: '申请状态更新成功', data: updatedApplication })
    } catch (error) {
      next(error)
    }
  }
)

router.delete(
  '/:id',
  authenticate,
  requirePermission('system:admin'),
  validate([param('id').notEmpty().withMessage('申请 ID 不能为空')]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await deleteApplication(req.params.id as string)
      res.json({ success: true, message: '申请删除成功' })
    } catch (error) {
      next(error)
    }
  }
)

export default router
