import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import { config } from '../config/index.js'
import { transaction } from '../database/pool.js'
import { ApiError } from '../middleware/errorHandler.js'
import logger from '../utils/logger.js'
import { opaque, digest, revokeAll } from './sessionService.js'
import { enrollment, encrypt, independentMfaKey, validCode } from './mfaService.js'
import { mailService } from './mailService.js'

export async function requestReset(email: string) {
  const token = opaque()
  const found = await transaction(async conn => {
    const [users] = await conn.execute<RowDataPacket[]>('SELECT id FROM users WHERE email=? FOR UPDATE', [email])
    if (!users.length) return false
    const id = users[0].id
    await conn.execute('UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=? AND used_at IS NULL', [id])
    await conn.execute(`INSERT INTO password_reset_tokens (id,user_id,token_hash,expires_at)
      VALUES (?,?,?,DATE_ADD(NOW(), INTERVAL 15 MINUTE))`, [randomUUID(), id, digest(token)])
    return true
  })
  if (found) void mailService.sendReset(email, config.frontendUrl + '/reset-password?token=' + token)
    .catch(error => logger.error('重置邮件发送失败', {
      code: ['EAUTH', 'ETIMEDOUT', 'ECONNECTION', 'EENVELOPE'].includes(error?.code) ? error.code : 'SMTP_ERROR'
    }))
}

export async function resetPassword(token: string, password: string) {
  return transaction(async conn => {
    const invalid = ApiError.badRequest('重置链接无效或已过期')
    const hash = digest(token)
    const [owner] = await conn.execute<RowDataPacket[]>('SELECT user_id FROM password_reset_tokens WHERE token_hash=?', [hash])
    if (!owner.length) throw invalid
    const id = owner[0].user_id
    await conn.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [id])
    const [rows] = await conn.execute<RowDataPacket[]>(`SELECT id FROM password_reset_tokens
      WHERE token_hash=? AND used_at IS NULL AND expires_at>NOW() FOR UPDATE`, [hash])
    if (!rows.length) throw invalid
    await conn.execute('UPDATE password_reset_tokens SET used_at=NOW() WHERE id=?', [rows[0].id])
    await conn.execute('UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=?',
      [await bcrypt.hash(password, config.bcrypt.saltRounds), id])
    await revokeAll(conn, id)
    return id as string
  })
}

export async function manageMfa(id: string, action: 'setup' | 'verify' | 'disable', code: unknown, password?: string) {
  return transaction(async conn => {
    const [rows] = await conn.execute<RowDataPacket[]>('SELECT mfa_enabled,mfa_secret_enc,mfa_last_used_step,password_hash FROM users WHERE id=? FOR UPDATE', [id])
    const user = rows[0]
    if (action === 'setup' && !user.mfa_enabled) {
      if (process.env.NODE_ENV === 'production' && !independentMfaKey()) throw ApiError.forbidden('未配置独立 MFA 加密密钥')
      const data = enrollment(id)
      await conn.execute('UPDATE users SET mfa_secret_enc=?,mfa_last_used_step=NULL WHERE id=?', [encrypt(data.secret), id])
      return data
    }
    const disable = action === 'disable'
    const step = validCode(user.mfa_secret_enc, code)
    if (action === 'setup' || !!user.mfa_enabled !== disable || step === null || step <= (user.mfa_last_used_step ?? -1) ||
        (disable && (typeof password !== 'string' || !await bcrypt.compare(password, user.password_hash)))) {
      throw ApiError.forbidden('验证失败或状态不允许')
    }
    await conn.execute(disable ? 'UPDATE users SET mfa_enabled=0,mfa_secret_enc=NULL,mfa_last_used_step=? WHERE id=?'
      : 'UPDATE users SET mfa_enabled=1,mfa_last_used_step=? WHERE id=?', [step, id])
    return { mfaEnabled: !disable }
  })
}
