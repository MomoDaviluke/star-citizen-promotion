import { initTracing } from './observability/tracing.js'
import { startSessionCleanupJob } from './services/sessionCleanup.js'
import { closeMailTransport } from './services/mailService.js'
import { independentMfaKey } from './services/mfaService.js'
import { startWorker } from './worker.js'
import { acquireLock } from './utils/distributedLock.js'
import { registerLifecycle } from './bootstrap/lifecycle.js'
import { config } from './config/index.js'
import { initDatabase, closePool } from './database/init.js'
import { startAuditCleanupJob } from './middleware/auditLogger.js'
import { closePgPool } from './services/ai/pgPool.js'
import { closeRedis, prepareSharedRedis } from './services/ai/redisClient.js'
import logger from './utils/logger.js'
import { startWebSocket, closeWebSocket } from './websocket.js'

const mode = process.env.RUN_MODE || 'all'

async function startServer() {
  if (mode === 'worker') return startWorker()
  if (mode !== 'all' && mode !== 'api') throw new Error('RUN_MODE 无效')
  if (config.nodeEnv === 'production') {
    if (!independentMfaKey()) logger.warn('请配置独立的 MFA_ENCRYPTION_KEY（至少 32 字符），已禁止新 MFA 绑定')
    if (!process.env.SMTP_HOST) logger.warn('未配置 SMTP_HOST，无法发送重置邮件')
  }
  await initTracing()
  const { createApp } = await import('./app.js')
  const { app, monitorScheduler, metricsCollector } = createApp()
  await initDatabase()
  await prepareSharedRedis()
  const server = app.listen(config.port, () => {
    logger.info('服务器已启动', { port: config.port, environment: config.nodeEnv })
  })
  await startWebSocket(server)
  const stopAudit = mode === 'all' ? startAuditCleanupJob(acquireLock) : () => {}
  if (mode === 'all') monitorScheduler.start()
  registerLifecycle(server, {
    closeMail: closeMailTransport, stopSessions: mode === 'all' ? startSessionCleanupJob(acquireLock) : undefined,
    closeWebSocket, stopAudit, stopMonitor() { monitorScheduler.stop(); metricsCollector.stop() },
    closePool, closePgPool, closeRedis
  })
}

startServer().catch(() => {
  logger.error('服务器启动失败')
  process.exit(1)
})
