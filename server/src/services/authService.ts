/**
 * @file 认证业务服务层
 * @description 封装用户注册、登录、资料管理等业务逻辑，支持事务保护
 * @module server/services/authService
 */

import bcrypt from 'bcryptjs'
import { v4 as uuidv4 } from 'uuid'
import { PoolConnection, RowDataPacket } from 'mysql2/promise'
import { config } from '../config/index.js'
import { issue, revokeAll, rotate } from './sessionService.js'
import { permissionsFor } from '../config/permissions.js'
import { validCode } from './mfaService.js'
import { queryOne, transaction } from '../database/pool.js'
import { ApiError } from '../middleware/errorHandler.js'

export interface User {
  id: string
  username: string
  email: string
  role: string
  permissions?: readonly string[]
  mfaEnabled?: boolean
  avatar?: string | null
  createdAt?: string
}

export interface AuthResult {
  user: User
  refreshToken: string
  token: string
}

/**
 * 用户注册
 */
export async function registerUser({ username, email, password }: {
  username: string
  email: string
  password: string
}, ua?: string): Promise<AuthResult> {
  return transaction<AuthResult>(async (conn: PoolConnection) => {
    const [existingUsers] = await conn.execute<RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ? OR username = ?',
      [email, username]
    )

    if (existingUsers.length > 0) {
      throw ApiError.conflict('用户名或邮箱已被注册')
    }

    const passwordHash = await bcrypt.hash(password, config.bcrypt.saltRounds)
    const userId = uuidv4()

    await conn.execute(
      'INSERT INTO users (id, username, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [userId, username, email, passwordHash, 'member']
    )

    const pair = await issue(conn, userId, 1, ua)

    return {
      user: {
        id: userId,
        username,
        email,
        role: 'member', permissions: [], mfaEnabled: false
      },
      ...pair
    }
  })
}

/**
 * 用户登录
 */
export async function loginUser(email: string, password: string, code?: string, ua?: string): Promise<AuthResult> {
  const user = await queryOne<{
    id: string
    username: string
    email: string
    role: string
    avatar: string | null
    password_hash: string
    mfa_enabled: number
    token_version: number
  }>('SELECT id, username, email, role, avatar, password_hash, mfa_enabled, token_version FROM users WHERE email = ?', [email])

  if (!user) {
    throw ApiError.unauthorized('邮箱或密码错误')
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash)
  if (!isPasswordValid) {
    throw ApiError.unauthorized('邮箱或密码错误')
  }

  const pair = await transaction(async conn => {
    const [rows] = await conn.execute<RowDataPacket[]>('SELECT token_version,mfa_enabled,mfa_secret_enc,mfa_last_used_step FROM users WHERE id=? FOR UPDATE', [user.id])
    if (!rows.length || rows[0].token_version !== user.token_version || rows[0].mfa_enabled !== user.mfa_enabled) throw ApiError.unauthorized()
    if (rows[0].mfa_enabled) {
      const step = validCode(rows[0].mfa_secret_enc, code)
      if (step === null || step <= (rows[0].mfa_last_used_step ?? -1)) {
        throw Object.assign(ApiError.unauthorized('请输入有效的动态验证码'), { code: 'MFA_REQUIRED' })
      }
      await conn.execute('UPDATE users SET mfa_last_used_step=? WHERE id=?', [step, user.id])
    }
    return issue(conn, user.id, user.token_version, ua)
  })

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      permissions: permissionsFor(user.role), mfaEnabled: !!user.mfa_enabled,
      avatar: user.avatar
    },
    ...pair
  }
}

/**
 * 通过 ID 获取用户信息
 */
export async function getUserById(userId: string): Promise<User | null> {
  const user = await queryOne<User>('SELECT id, username, email, role, avatar, created_at, mfa_enabled AS mfaEnabled FROM users WHERE id = ?', [userId])
  return user && { ...user, mfaEnabled: !!user.mfaEnabled, permissions: permissionsFor(user.role) }
}

/**
 * 更新用户资料
 */
export async function updateUserProfile(userId: string, { username, avatar }: {
  username?: string
  avatar?: string | null
}): Promise<User> {
  return transaction<User>(async (conn: PoolConnection) => {
    const updates: string[] = []
    const values: unknown[] = []

    if (username) {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM users WHERE username = ? AND id != ?',
        [username, userId]
      )
      if (existing.length > 0) {
        throw ApiError.conflict('用户名已被使用')
      }
      updates.push('username = ?')
      values.push(username)
    }

    if (avatar !== undefined) {
      updates.push('avatar = ?')
      values.push(avatar)
    }

    if (updates.length === 0) {
      throw ApiError.badRequest('没有要更新的内容')
    }

    values.push(userId)

    await conn.execute(
      `UPDATE users SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      values as never
    )

    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT id, username, email, role, avatar, created_at, mfa_enabled AS mfaEnabled FROM users WHERE id = ?',
      [userId]
    )

    return { ...rows[0], permissions: permissionsFor(rows[0].role), mfaEnabled: !!rows[0].mfaEnabled } as User
  })
}

/**
 * 修改密码
 */
export async function changePassword(userId: string, currentPassword: string, newPassword: string, ua?: string) {
  return transaction(async (conn: PoolConnection) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT password_hash FROM users WHERE id = ? FOR UPDATE',
      [userId]
    )

    if (rows.length === 0) {
      throw ApiError.notFound('用户不存在')
    }

    const isPasswordValid = await bcrypt.compare(currentPassword, (rows[0] as { password_hash: string }).password_hash)
    if (!isPasswordValid) {
      throw ApiError.unauthorized('当前密码错误')
    }

    const newPasswordHash = await bcrypt.hash(newPassword, config.bcrypt.saltRounds)

    await conn.execute(
      'UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [newPasswordHash, userId]
    )
    const [updated] = await conn.execute<RowDataPacket[]>('SELECT token_version FROM users WHERE id = ?', [userId])
    await revokeAll(conn, userId)
    await conn.execute('UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=? AND used_at IS NULL', [userId])
    return issue(conn, userId, updated[0].token_version, ua)
  })
}

export async function revokeUserSessions(userId: string) {
  await transaction(async conn => {
    await conn.execute('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [userId])
    await revokeAll(conn, userId)
  })
}

export async function refreshUserToken(token: string, ua?: string) {
  const result = await rotate(token, ua)
  if (!result) throw ApiError.unauthorized()
  return result
}
