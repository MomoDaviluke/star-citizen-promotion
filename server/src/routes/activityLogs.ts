import { queryRead } from '../database/pool.js'
import type { RowDataPacket } from 'mysql2/promise'
/**
 * @file 活动日志路由
 * @description 查询系统活动日志（管理员专用）
 * @module server/routes/activityLogs
 */

import { Router, Response, NextFunction } from 'express'
import { limiterOptions } from '../middleware/rateLimiters.js'
import rateLimit from 'express-rate-limit'
import { authenticate, requirePermission, AuthenticatedRequest } from '../middleware/auth.js'
import { paginate, PaginatedRequest } from '../middleware/pagination.js'
import { getActivityLogs } from '../services/activityLogService.js'

const router = Router()

/**
 * 管理员路由专用速率限制
 * @description 1 分钟内最多 30 次请求，比全局 apiLimiter 更严格
 *   显式 inline 调用 rateLimit() 以满足 CodeQL 静态分析（跨文件 import 无法识别）
 */
const adminRateLimiter = rateLimit(limiterOptions({
  prefix: 'activity',
  windowMs: 60 * 1000,
  max: 30,
  message: { error: '管理员操作过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
}))

/**
 * 获取活动日志列表
 * @description 管理员专用，支持按 action/userId 筛选，分页返回
 *   中间件顺序：adminRateLimiter → authenticate → requirePermission
 *   先限流再认证，防止未认证请求压垮认证服务（CodeQL 要求 rateLimit 在 authenticate 之前）
 */
router.get(
  '/',
  adminRateLimiter,
  authenticate,
  requirePermission('audit:read'),
  paginate(50, 200),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { action, userId } = req.query as { action?: string; userId?: string }
      const { limit, offset } = (req as PaginatedRequest).pagination

      const result = await getActivityLogs({ action, userId, limit, offset })

      res.json({
        success: true,
        data: result.logs,
        pagination: result.pagination
      })
    } catch (error) {
      next(error)
    }
  }
)

export function csvCell(value: unknown) {
  const text = typeof value === 'object' && value ? JSON.stringify(value) : String(value ?? '')
  return '"' + (/^\s*[=+@\-\t\r\n]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
}

router.get('/export', adminRateLimiter, authenticate, requirePermission('audit:export'), async (req, res, next) => {
  try {
    const { format = 'json', from, to, action, userId } = req.query
    if ((format !== 'json' && format !== 'csv') ||
        [from, to].some(v => v !== undefined && (typeof v !== 'string' || !Number.isFinite(Date.parse(v)))) ||
        [action, userId].some(v => v !== undefined && typeof v !== 'string')) {
      res.status(400).json({ error: '导出参数无效' })
      return
    }
    const filters: string[] = []
    const values: unknown[] = []
    for (const [condition, value] of [['created_at >= ?', from], ['created_at <= ?', to], ['action = ?', action], ['user_id = ?', userId]] as const) {
      if (typeof value !== 'string') continue
      filters.push(condition)
      values.push(condition.startsWith('created_at') ? new Date(value) : value)
    }
    const fields = ['id', 'user_id', 'action', 'entity_type', 'entity_id', 'details', 'created_at']
    const rows = await queryRead<RowDataPacket[]>('SELECT ' + fields.join(',') + ' FROM activity_logs' +
      (filters.length ? ' WHERE ' + filters.join(' AND ') : '') + ' ORDER BY created_at DESC LIMIT 5000', values)
    res.set('Cache-Control', 'no-store').attachment('audit.' + format)
    if (format === 'json') res.json(rows)
    else res.type('text/csv').send([fields.join(','), ...rows.map(row => fields.map(key => csvCell(row[key])).join(','))].join('\r\n'))
  } catch (error) { next(error) }
})

export default router
