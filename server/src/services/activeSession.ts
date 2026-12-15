import { queryOne } from '../database/pool.js'

export async function activeSession(userId: string, sid?: string) {
  if (!sid) return process.env.NODE_ENV !== 'production' || process.env.ALLOW_LEGACY_TOKENS === 'true'
  return !!await queryOne('SELECT id FROM user_sessions WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>NOW()', [sid, userId])
}
