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
    closeWebSocket, stopAudit, stopMonitor() { monitorScheduler.stop(); metricsCollector.stop() },
    closePool, closePgPool, closeRedis
  })
}

startServer().catch(() => {
  logger.error('服务器启动失败')
  process.exit(1)
})
