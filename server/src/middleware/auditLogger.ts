/**
 * @file 审计日志中间件
 * @description 自动记录管理操作的审计日志到 activity_logs 表
 * @module server/middleware/auditLogger
 */

import { claimPeriod, type AcquireLock } from '../utils/distributedLock.js'
import { v4 as uuidv4 } from 'uuid'
import { Response, NextFunction } from 'express'
import { query } from '../database/pool.js'
import logger from '../utils/logger.js'
import { AuthenticatedRequest } from './auth.js'
import { ResultSetHeader } from 'mysql2/promise'

const AUDITED_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']

const ENTITY_MAP: Record<string, string> = {
  '/api/members': 'member',
  '/api/pilots': 'pilot',
  '/api/projects': 'project',
  '/api/applications': 'application',
  '/api/auth': 'user',
  '/api/events': 'event',
  '/api/fleet': 'ship',
  '/api/settings': 'setting',
  '/api/admin': 'admin',
  '/api/stats': 'stat'
}

function getAction(method: string, path: string): string {
  if (method === 'POST') {
    const route = path.toLowerCase().replace(/\/$/, '')
    const auth = route.match(/^\/api\/auth\/(login|logout|register|refresh)$/)
    const mfa = route.match(/^\/api\/auth\/mfa\/(setup|verify|disable)$/)
    if (mfa) return 'mfa_' + mfa[1]
    if (auth) return auth[1]
    if (route.startsWith('/api/auth/password-reset')) return 'password_reset'
    const event = route.match(/^\/api\/events\/[^/]+\/(join|leave)$/)
    if (event) return event[1]
    if (route === '/api/admin/reset-db') return 'reset_db'
    if (route === '/api/admin/clear-cache') return 'clear_cache'
    if (route === '/api/applications/search') return 'search'
    return 'create'
  }
  if (method === 'DELETE' && path.startsWith('/api/auth/sessions/')) return 'session_revoke'
  if (method === 'DELETE') return 'delete'
  if (method === 'PUT' || method === 'PATCH') {
    if (path.includes('/password')) return 'password_change'
    if (path.includes('/profile')) return 'profile_update'
    return 'update'
  }
  return 'unknown'
}

function getEntityId(path: string, params?: Record<string, string>): string | null {
  if (params?.id && /^[\w-]{1,36}$/.test(params.id)) return params.id
  const uuidMatch = path.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
  if (uuidMatch) return uuidMatch[0]
  return null
}

const AUDIT_LOG_RETENTION_DAYS = 90

export async function cleanupAuditLogs(acquire?: AcquireLock): Promise<number> {
  try {
    if (!await claimPeriod(acquire, 'audit', 86_400_000)) return 0
    const result = await query<ResultSetHeader>(
      'DELETE FROM activity_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
      [AUDIT_LOG_RETENTION_DAYS]
    )
    if (result.affectedRows > 0) {
      logger.info('审计日志清理完成', {
        retentionDays: AUDIT_LOG_RETENTION_DAYS,
        deletedRows: result.affectedRows
      })
    }
    return result.affectedRows
  } catch {
    logger.error('审计日志清理失败')
    return 0
  }
}

export function startAuditCleanupJob(acquire?: AcquireLock): () => void {
  const now = new Date()
  const next3am = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 3, 0, 0)
  const msUntil3am = next3am.getTime() - now.getTime()

  let interval: NodeJS.Timeout | undefined
  const initial = setTimeout(() => {
    void cleanupAuditLogs(acquire)
    interval = setInterval(() => cleanupAuditLogs(acquire), 24 * 60 * 60 * 1000).unref()
  }, msUntil3am).unref()

  logger.info('审计日志定时清理任务已启动', { firstRun: next3am.toISOString() })
  return () => {
    clearTimeout(initial)
    clearInterval(interval)
  }
}

export function auditLogger(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!AUDITED_METHODS.includes(req.method)) {
    next()
    return
  }

  // req.url is mount-relative and changes as Express enters child routers.
  const path = (req.originalUrl || req.url).split('?')[0].replace(/^\/api\/v1(?=\/|$)/i, '/api')
  const resource = path.split('/').slice(0, 3).join('/').toLowerCase()
  const entityType = ENTITY_MAP[resource]
  // Receipt status checks are reads and must not create activity records.
  if (!entityType || /^\/api\/applications\/status\/?$/i.test(path)) {
    next()
    return
  }

  const originalJson = res.json.bind(res)
  res.json = function (data: unknown) {
    // Store the route template, not a URL carrying query data or path tokens.
    const route = typeof req.route?.path === 'string' ? req.route.path : '/'
    const routeTemplate = resource + (route === '/' ? '' : route)
    writeAuditLog(req, res.statusCode, data, entityType, path, routeTemplate).catch(() => {
      logger.error('审计日志写入失败')
    })

    return originalJson(data)
  }

  next()
}

interface AuditDetails {
  method: string
  path: string
  statusCode: number
  changedFields?: string[]
  status?: string
  success: boolean
}

async function writeAuditLog(
  req: AuthenticatedRequest,
  statusCode: number,
  responseData: unknown,
  entityType: string,
  path: string,
  routeTemplate: string
): Promise<void> {
  try {
    const action = getAction(req.method, path)
    const response = responseData as { success?: boolean, data?: { id?: unknown, user?: { id?: unknown } } }
    const success = statusCode >= 200 && statusCode < 300 && response?.success !== false
    let entityId = entityType === 'user' ? null : getEntityId(path, req.params as Record<string, string>)
    if (success && !entityId) {
      const id = entityType === 'user' ? req.user?.id ?? response?.data?.user?.id
        : action === 'create' ? response?.data?.id : null
      if (typeof id === 'string' && /^[\w-]{1,36}$/.test(id)) entityId = id
    }
    const details: AuditDetails = {
      method: req.method,
      path: routeTemplate,
      statusCode,
      success
    }

    const fields = ['username', 'avatar', 'role', 'status', 'title', 'description', 'enabled', 'note', 'name', 'startTime', 'endTime']
      .filter(key => Object.hasOwn(req.body ?? {}, key))
    if (fields.length) details.changedFields = fields
    if (['pending', 'approved', 'rejected', 'active', 'inactive'].includes(req.body?.status)) details.status = req.body.status

    // Record who changed which resource and its outcome, not the mutation body.
    await query(
      `INSERT INTO activity_logs (id, user_id, action, entity_type, entity_id, details, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uuidv4(),
        req.user?.id || null,
        action,
        entityType,
        entityId,
        JSON.stringify(details),
        null,
        null
      ]
    )
  } catch {
    logger.error('审计日志写入失败')
  }
}

export default auditLogger

export async function recordSecurityAudit(userId: string, action: string) {
  logger.warn('高危安全事件', { action })
  try {
    await query('INSERT INTO activity_logs (id,user_id,action,entity_type,entity_id,details) VALUES (?,?,?,?,?,?)',
      [uuidv4(), userId, action, 'user', userId, JSON.stringify({ severity: 'high' })])
  } catch { logger.error('安全审计写入失败') }
}
