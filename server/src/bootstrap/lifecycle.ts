import { shutdownTracing } from '../observability/tracing.js'
import type { EventEmitter } from 'node:events'
import { closeActiveStreams } from '../utils/activeStreams.js'
import logger from '../utils/logger.js'

function fatalDetails(reason: unknown) {
  if (!(reason instanceof Error)) return { message: 'Unknown fatal error' }
  // 驱动错误可能附带 SQL、URL、凭据或请求体。堆栈只保留调用帧。
  const sensitive = /password|secret|token|authorization|cookie|bearer|api[_-]?key|:\/\/|sql|duplicate entry/i
  const message = sensitive.test(reason.message) ? '[REDACTED]' : reason.message.split('\n')[0].slice(0, 300)
  const stack = reason.stack?.split('\n').filter(line => /^\s+at /.test(line) && !sensitive.test(line)).join('\n')
  return { message, stack }
}

type Stop = () => void | Promise<void>
interface Hooks {
  shutdownTimeoutMs?: number
  processLike?: Pick<EventEmitter, 'on'>
  exit?: (code: number) => void
  closeWebSocket: Stop
  stopAudit: Stop
  stopSessions?: Stop
  closeMail?: Stop
  stopMonitor: Stop
  closePool: Stop
  closePgPool: Stop
  closeRedis: Stop
}

interface HttpServer {
  close(done: (error?: Error) => void): void
  closeAllConnections?(): void
  closeIdleConnections?(): void
}

export function registerLifecycle(server: HttpServer | null, hooks: Hooks) {
  const events = hooks.processLike ?? process
  const exit = hooks.exit ?? process.exit
  let stopping = false
  let code = 0
  let rejections = 0

  function drainHttp() {
    if (!server) return
    return new Promise<void>((resolve, reject) => {
      const grace = setTimeout(() => server.closeAllConnections?.(), 3000)
      grace.unref()
      server.close(error => {
        clearTimeout(grace)
        if (error) reject(error)
        else resolve()
      })
      server.closeIdleConnections?.()
    })
  }

  async function shutdown() {
    if (stopping) return
    stopping = true
    const timer = setTimeout(() => {
      logger.error('优雅关闭超时，强制退出')
      exit(1)
    }, hooks.shutdownTimeoutMs ?? 30_000)
    timer.unref()

    const steps = { streams: closeActiveStreams, ws: hooks.closeWebSocket, http: drainHttp,
      audit: hooks.stopAudit, sessions: hooks.stopSessions, mail: hooks.closeMail, monitor: hooks.stopMonitor, mysql: hooks.closePool, pg: hooks.closePgPool, redis: hooks.closeRedis, tracing: shutdownTracing }
    for (const [resource, stop] of Object.entries(steps)) {
      try {
        await stop?.()
      } catch {
        code = 1
        logger.error('关闭资源失败', { resource })
      }
    }
    clearTimeout(timer)
    logger.info('服务器关闭完成', { code })
    exit(code)
  }

  for (const signal of ['SIGTERM', 'SIGINT']) events.on(signal, shutdown)
  events.on('uncaughtException', (reason: unknown) => {
    code = 1
    logger.error('uncaughtException', fatalDetails(reason))
    void shutdown()
  })
  events.on('unhandledRejection', (reason: unknown) => {
    logger.error('unhandledRejection', { ...fatalDetails(reason), count: ++rejections })
  })
}
