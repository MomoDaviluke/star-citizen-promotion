/**
 * @file 管理员路由
 * @description 高风险管理员操作（数据库重置、缓存清除、缓存统计）
 * @module server/routes/admin
 */

import rateLimit from 'express-rate-limit'
import { buildLimiterOptions } from '../middleware/rateLimiters.js'
import { Router, Response, NextFunction } from 'express'
import { body } from 'express-validator'
import { authenticate, requirePermission, AuthenticatedRequest } from '../middleware/auth.js'
import { validate } from '../middleware/validator.js'
import { initDatabase } from '../database/init.js'
import { ApiError } from '../middleware/errorHandler.js'
import { verifyAdminPassword } from '../services/adminService.js'
import { activeCache, clearAllCache, getCacheStats } from '../middleware/cache.js'
import logger from '../utils/logger.js'

const router = Router()
const adminLimiter = rateLimit(buildLimiterOptions({
  prefix: 'admin',
  windowMs: 60 * 1000, // 1 分钟
  max: 30,
  message: { error: '管理员操作过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
}))


const adminActionValidation = [
  body('confirmPassword').notEmpty().withMessage('请提供确认密码以执行此操作')
]

router.post(
  '/reset-db',
  adminLimiter,
  authenticate,
  requirePermission('system:admin'),
  validate(adminActionValidation),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { confirmPassword } = req.body as { confirmPassword: string }
      const isPasswordValid = await verifyAdminPassword(req.user!.id, confirmPassword)
      if (!isPasswordValid) {
        logger.warn('管理员操作密码验证失败', { userId: req.user!.id, action: 'reset-db' })
        throw ApiError.forbidden('确认密码错误，操作被拒绝')
      }

      logger.warn(`[SECURITY] 管理员 ${req.user!.id} 正在执行数据库初始化检查`)
      await initDatabase()
      res.json({ success: true, message: '数据库初始化检查已完成' })
    } catch (error) {
      next(error)
    }
  }
)

router.post(
  '/clear-cache',
  adminLimiter,
  authenticate,
  requirePermission('system:admin'),
  validate(adminActionValidation),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { confirmPassword } = req.body as { confirmPassword: string }
      const isPasswordValid = await verifyAdminPassword(req.user!.id, confirmPassword)
      if (!isPasswordValid) {
        logger.warn('管理员操作密码验证失败', { userId: req.user!.id, action: 'clear-cache' })
        throw ApiError.forbidden('确认密码错误，操作被拒绝')
      }

      logger.warn(`[SECURITY] 管理员 ${req.user!.id} 正在执行缓存清除操作`)
      const cacheStore = activeCache()
      const clearedCount = await clearAllCache(cacheStore)
      res.json({ success: true, mode: cacheStore.mode, ...(cacheStore.mode === 'redis'
        ? { message: '集群 HTTP 缓存已失效', namespaces: clearedCount }
        : { message: '当前服务进程的 HTTP 缓存已清除', cleared: clearedCount }) })
    } catch (error) {
      next(error)
    }
  }
)

router.get(
  '/cache-stats',
  adminLimiter,
  authenticate,
  requirePermission('system:admin'),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const stats = await getCacheStats()
      res.json({ success: true, data: stats })
    } catch (error) {
      next(error)
    }
  }
)

export default router
