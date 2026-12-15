import { queryOne } from '../database/pool.js'

export function legacySession() {
  return {
    active: process.env.NODE_ENV !== 'production' || process.env.ALLOW_LEGACY_TOKENS === 'true',
    tokenFamily: null
  }
}

export async function resolveActiveSession(userId: string, sid: string) {
  const row = await queryOne<{ token_family: string }>(
    'SELECT token_family FROM user_sessions WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>NOW()', [sid, userId])
  return { active: !!row, tokenFamily: row?.token_family ?? null }
}

export async function activeSession(userId: string, sid?: string) {
  if (!sid) return legacySession().active
  return (await resolveActiveSession(userId, sid)).active
}
