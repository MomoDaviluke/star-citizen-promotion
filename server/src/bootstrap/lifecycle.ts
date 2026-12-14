import type { EventEmitter } from 'node:events'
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
  processLike?: Pick<EventEmitter, 'on'>
  exit?: (code: number) => void
  closeWebSocket: Stop
  stopAudit: Stop
  stopMonitor: Stop
  closePool: Stop
  closePgPool: Stop
  closeRedis: Stop
}

interface HttpServer {
  close(done: (error?: Error) => void): void
  closeIdleConnections?(): void
}

export function registerLifecycle(server: HttpServer | null, hooks: Hooks) {
  const events = hooks.processLike ?? process
  const exit = hooks.exit ?? process.exit
  let stopping = false
  let code = 0

  async function shutdown() {
    if (stopping) return
    stopping = true
    const timer = setTimeout(() => {
      logger.error('优雅关闭超时，强制退出')
      exit(1)
    }, 30_000)
    timer.unref()

    const drained = new Promise<void>(resolve => {
      if (!server) return resolve()
      server.close(error => {
        if (error) code = 1
        resolve()
      })
      server.closeIdleConnections?.()
    })
    // 升级连接可能阻止 HTTP close 回调，先释放 WS。
    const steps = { ws: hooks.closeWebSocket, audit: hooks.stopAudit, monitor: hooks.stopMonitor,
      http: () => drained, mysql: hooks.closePool, pg: hooks.closePgPool, redis: hooks.closeRedis }
    for (const [resource, stop] of Object.entries(steps)) {
      try {
        await stop()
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
  for (const event of ['uncaughtException', 'unhandledRejection']) {
    events.on(event, (reason: unknown) => {
      code = 1
      logger.error(event, fatalDetails(reason))
      void shutdown()
    })
  }
}
