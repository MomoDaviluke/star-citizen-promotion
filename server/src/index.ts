import { createApp } from './app.js'
import { registerLifecycle } from './bootstrap/lifecycle.js'
import { config } from './config/index.js'
import { initDatabase, closePool } from './database/init.js'
import { startAuditCleanupJob } from './middleware/auditLogger.js'
import { closePgPool } from './services/ai/pgPool.js'
import { closeRedis } from './services/ai/redisClient.js'
import logger from './utils/logger.js'
import { startWebSocket, closeWebSocket } from './websocket.js'

const { app, monitorScheduler } = createApp()

async function startServer() {
  await initDatabase()
  const server = app.listen(config.port, () => {
    logger.info('服务器已启动', { port: config.port, environment: config.nodeEnv })
  })
  startWebSocket(server)
  const stopAudit = startAuditCleanupJob()
  monitorScheduler.start()
  registerLifecycle(server, {
    closeWebSocket, stopAudit, stopMonitor: () => monitorScheduler.stop(),
    closePool, closePgPool, closeRedis
  })
}

startServer().catch(() => {
  logger.error('服务器启动失败')
  process.exit(1)
})

export default app
