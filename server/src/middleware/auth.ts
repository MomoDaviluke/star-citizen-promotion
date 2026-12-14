import { activeSession } from '../services/activeSession.js'
import { permissionsFor, type Permission } from '../config/permissions.js'
/**
 * @file 认证授权中间件
 * @description JWT 令牌验证、角色鉴权
 * @module server/middleware/auth
 */

import { Request, Response, NextFunction } from 'express'
import { verifyToken } from '../utils/jwt.js'
import { ApiError } from './errorHandler.js'
import { queryOne } from '../database/pool.js'

export interface AuthenticatedUser {
  id: string
  sessionId?: string
  role?: string
  email?: string
  username?: string
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser
}

/**
 * 验证 JWT 令牌
 * @description 从 cookie 或 Authorization header 提取并验证 JWT token
 *              解码后查询数据库验证用户是否仍然存在，防止已删除用户的 Token 继续有效
 *              将用户信息（id, role）注入 req.user
 */
export async function authenticate(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.auth_token || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.substring(7) : null)

  if (!token) {
    next(ApiError.unauthorized('缺少认证令牌'))
    return
  }

  // 验证 JWT 签名和有效期
  let decoded: ReturnType<typeof verifyToken>
  try {
    decoded = verifyToken(token)
  } catch (err) {
    if ((err as Error).name === 'TokenExpiredError') {
      next(ApiError.unauthorized('认证令牌已过期'))
      return
    }
    next(ApiError.unauthorized('无效的认证令牌'))
    return
  }

  // 验证用户是否仍然存在且未被禁用，防止已删除用户的 Token 继续有效
  try {
    const user = await queryOne<{ token_version: number; id: string; role: string }>(
      'SELECT id, token_version, role FROM users WHERE id = ?',
      [decoded.userId]
    )

    if (!user) {
      next(ApiError.unauthorized('用户不存在或已被禁用'))
      return
    }

    if (decoded.tokenVersion !== user.token_version || !await activeSession(user.id, decoded.sid)) {
      next(ApiError.unauthorized('会话已失效，请重新登录'))
      return
    }
    req.user = {
      id: user.id,
      ...(decoded.sid && { sessionId: decoded.sid }),
      role: user.role
    }
    next()
  } catch {
    next(ApiError.internal('认证验证失败'))
  }
}

/**
 * 可选认证中间件
 * @description 即使未携带令牌也不报错，用于公开接口的增强验证
 *              携带有效令牌时查库验证用户存在性，防止已删除用户的 Token 继续有效
 */
export async function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.auth_token || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.substring(7) : null)

  if (!token) {
    next()
    return
  }

  try {
    const decoded = verifyToken(token)

    // 查库验证用户是否仍然存在，与 authenticate 保持一致
    // 同时取出 email/username 供 applications 等路由做资源归属校验
    const user = await queryOne<{ token_version: number; id: string; role: string; email: string; username: string }>(
      'SELECT id, token_version, role, email, username FROM users WHERE id = ?',
      [decoded.userId]
    )

    if (user && decoded.tokenVersion === user.token_version && await activeSession(user.id, decoded.sid)) {
      req.user = { id: user.id, role: user.role, email: user.email, username: user.username }
    }
  } catch {
    // Token 无效或过期，继续处理但不带用户信息
  }

  next()
}

/**
 * 角色鉴权中间件工厂
 * @param allowedRoles - 允许的角色列表
 * @returns Express 中间件函数
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user || !req.user.id) {
      next(ApiError.unauthorized('请先登录'))
      return
    }

    // authenticate 已将 role 注入 req.user，无需重复查库
    const userRole = req.user.role
    if (!userRole || !allowedRoles.includes(userRole)) {
      next(ApiError.forbidden('权限不足，无权访问此资源'))
      return
    }

    next()
  }
}

/**
 * 管理员鉴权中间件
 * @description 兼容现有管理员与超级管理员
 */
export const requireAdmin = requireRole('admin', 'super_admin')

export function requirePermission(...required: Permission[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user?.id) return next(ApiError.unauthorized())
    const allowed = permissionsFor(req.user.role)
    if (!required.every(p => allowed.includes(p))) return next(ApiError.forbidden())
    next()
  }
}
