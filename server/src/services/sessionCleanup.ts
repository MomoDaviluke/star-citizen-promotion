import type { ResultSetHeader } from 'mysql2/promise'
import { query } from '../database/pool.js'
import { claimPeriod, type AcquireLock } from '../utils/distributedLock.js'
import logger from '../utils/logger.js'

const day = 86_400_000
const statements = [
  `DELETE FROM user_sessions WHERE expires_at < DATE_SUB(NOW(), INTERVAL 1 DAY)
    OR (revoked_at IS NOT NULL AND revoked_at < DATE_SUB(NOW(), INTERVAL 7 DAY)) LIMIT 1000`,
  `DELETE FROM password_reset_tokens WHERE expires_at < DATE_SUB(NOW(), INTERVAL 1 DAY)
    OR (used_at IS NOT NULL AND used_at < DATE_SUB(NOW(), INTERVAL 1 DAY)) LIMIT 1000`
]

export function startSessionCleanupJob(acquire: AcquireLock) {
  let stopped = false
  let running: Promise<void> | undefined
  async function clean() {
    if (!await claimPeriod(acquire, 'auth-cleanup', day)) return
    for (const sql of statements) {
      for (let i = 0; !stopped && i < 100; i++) {
        if ((await query<ResultSetHeader>(sql)).affectedRows < 1000) break
      }
    }
  }
  function tick() {
    running ??= clean().catch(() => { logger.warn('认证会话清理失败') }).finally(() => { running = undefined })
  }
  const timer = setInterval(tick, day)
  timer.unref()
  tick()
  return async () => {
    stopped = true
    clearInterval(timer)
    await running
  }
}
