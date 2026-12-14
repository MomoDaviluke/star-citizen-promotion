import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise'
import { query, transaction } from '../database/pool.js'
import { generateToken } from '../utils/jwt.js'
import { ApiError } from '../middleware/errorHandler.js'

export const opaque = () => randomBytes(32).toString('hex')
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')

function summary(ua: string) {
  const browser = ua.match(/Edg|Firefox|Chrome|Safari|Opera|curl/i)?.[0] || '未知浏览器'
  const os = ua.match(/Windows|Android|iPhone|iPad|Mac OS|Linux/i)?.[0] || '未知系统'
  return browser + ' · ' + os
}

export async function issue(conn: PoolConnection, userId: string, tokenVersion: number, ua = '', family: string = randomUUID()) {
  const sid = randomUUID()
  const refreshToken = opaque()
  await conn.execute(`INSERT INTO user_sessions (id,user_id,token_family,refresh_token_hash,user_agent_summary,expires_at)
    VALUES (?,?,?,?,?,DATE_ADD(NOW(), INTERVAL 7 DAY))`, [sid, userId, family, digest(refreshToken), summary(ua)])
  return { token: generateToken({ userId, tokenVersion, sid, type: 'access' }), refreshToken }
}

export async function revokeAll(conn: PoolConnection, id: string) {
  await conn.execute('UPDATE user_sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL', [id])
}

export async function rotate(token: string, ua?: string) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw ApiError.unauthorized()
  const hash = digest(token)
  return transaction(async conn => {
    // Lock the account first, consistently with password changes and logout.
    const [owner] = await conn.execute<RowDataPacket[]>('SELECT user_id FROM user_sessions WHERE refresh_token_hash=?', [hash])
    if (!owner.length) return null
    const id = owner[0].user_id
    const [users] = await conn.execute<RowDataPacket[]>('SELECT token_version FROM users WHERE id=? FOR UPDATE', [id])
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT id,token_family,revoked_at,expires_at<=NOW() AS expired FROM user_sessions WHERE refresh_token_hash=? FOR UPDATE', [hash])
    const row = rows[0]
    if (!row || !users.length) return null
    if (row.revoked_at) {
      await conn.execute('UPDATE user_sessions SET revoked_at=NOW() WHERE token_family=? AND revoked_at IS NULL', [row.token_family])
      await conn.execute('UPDATE users SET token_version=token_version+1 WHERE id=?', [id])
      return { reuse: String(id) }
    }
    await conn.execute('UPDATE user_sessions SET revoked_at=NOW() WHERE id=?', [row.id])
    if (row.expired) return null
    return issue(conn, id, users[0].token_version, ua, row.token_family)
  })
}

export async function sessions(userId: string, sid?: string) {
  const rows = await query<RowDataPacket[]>(`SELECT id,user_agent_summary AS userAgentSummary,last_active_at AS lastActiveAt,
    created_at AS createdAt,expires_at AS expiresAt FROM user_sessions
    WHERE user_id=? AND revoked_at IS NULL AND expires_at>NOW() ORDER BY last_active_at DESC`, [userId])
  return rows.map(row => ({ ...row, isCurrent: row.id === sid }))
}

export async function revokeDevice(userId: string, id: string) {
  const result = await query<ResultSetHeader>(`UPDATE user_sessions live JOIN user_sessions target
    ON live.token_family=target.token_family AND live.user_id=target.user_id
    SET live.revoked_at=NOW() WHERE target.id=? AND target.user_id=? AND live.revoked_at IS NULL`, [id, userId])
  if (!result.affectedRows) throw ApiError.notFound('设备不存在')
}
