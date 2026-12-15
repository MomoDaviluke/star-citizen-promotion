import { initTracing } from './observability/tracing.js'
import { startSessionCleanupJob } from './services/sessionCleanup.js'
import { pathToFileURL } from 'node:url'
import { initDatabase, closePool } from './database/init.js'
import { registerLifecycle } from './bootstrap/lifecycle.js'
import { startAuditCleanupJob } from './middleware/auditLogger.js'
import { MetricsCollector } from './monitoring/collector.js'
import { acquireLock } from './utils/distributedLock.js'
import { closeRedis, prepareSharedRedis } from './services/ai/redisClient.js'
import logger from './utils/logger.js'
import { AlertEngine } from './monitoring/alertEngine.js'
import { MonitorScheduler } from './monitoring/scheduler.js'
import { MysqlAlertRepository, purgeReportsBefore } from './database/monitorStore.js'
import { WebhookNotifier, type WebhookFormat as WebhookNotifierFormat } from './monitoring/webhookNotifier.js'

export function createMonitoring(metricsCollector = new MetricsCollector()) {
  const alertRepository = new MysqlAlertRepository()
  const alertEngine = new AlertEngine({
    repository: alertRepository,
    notifier: process.env.MONITOR_WEBHOOK_URL
      ? new WebhookNotifier({
          url: process.env.MONITOR_WEBHOOK_URL,
          format: process.env.MONITOR_WEBHOOK_FORMAT as WebhookNotifierFormat | undefined
        })
      : undefined
  })
  const monitorScheduler = new MonitorScheduler(metricsCollector, alertEngine, {
    acquireLock,
    purger: alertRepository,
    reportPurger: { purgeResolvedBefore: purgeReportsBefore }
  })

  return { metricsCollector, alertEngine, monitorScheduler }
}

export async function startWorker() {
  await initTracing({ serviceName: 'star-citizen-worker' })
  await initDatabase()
  await prepareSharedRedis()
  const { metricsCollector, monitorScheduler } = createMonitoring()
  monitorScheduler.start(true)
  const stopAudit = startAuditCleanupJob(acquireLock)
  registerLifecycle(null, {
    closeWebSocket() {}, closePgPool() {}, stopAudit, stopSessions: startSessionCleanupJob(acquireLock), closePool, closeRedis,
    stopMonitor() {
      monitorScheduler.stop()
      metricsCollector.stop()
    },
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startWorker().catch(() => {
    logger.error('后台任务启动失败')
    process.exit(1)
  })
}
