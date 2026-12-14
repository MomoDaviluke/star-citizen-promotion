import { jest } from '@jest/globals'
import { EventEmitter } from 'node:events'
import { registerLifecycle } from '../../src/bootstrap/lifecycle.js'
import { startAuditCleanupJob } from '../../src/middleware/auditLogger.js'
import logger from '../../src/utils/logger.js'

beforeEach(() => { jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }) })
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

test.each(['SIGTERM', 'SIGINT', 'uncaughtException'])('%s drains once', async event => {
  const processLike = new EventEmitter()
  const calls: string[] = []
  const step = (name: string) => () => { calls.push(name) }
  const exit = jest.fn()
  const log = jest.spyOn(logger, 'error').mockImplementation(() => logger)
  registerLifecycle({
    close(done) { step('http')(); done() },
    closeIdleConnections: step('idle')
  }, {
    processLike, exit, closeWebSocket: step('ws'), stopAudit: step('audit'),
    stopMonitor: step('monitor'), closePool: step('mysql'), closePgPool: step('pg'), closeRedis: step('redis')
  })
  processLike.emit(event, Object.assign(new Error('failure token=never-log'), { password: 'never-log' }))
  processLike.emit('SIGTERM')
  await jest.advanceTimersByTimeAsync(0)
  expect(calls).toEqual(['ws', 'http', 'idle', 'audit', 'monitor', 'mysql', 'pg', 'redis'])
  expect(exit).toHaveBeenCalledTimes(1)
  expect(exit).toHaveBeenCalledWith(event.startsWith('SIG') ? 0 : 1)
  if (!event.startsWith('SIG')) expect(log).toHaveBeenCalled()
  expect(JSON.stringify(log.mock.calls)).not.toContain('never-log')
  expect(jest.getTimerCount()).toBe(0)
})

test('audit cleanup cancels both initial and recurring timers', async () => {
  startAuditCleanupJob()()
  expect(jest.getTimerCount()).toBe(0)
  const stop = startAuditCleanupJob()
  await jest.advanceTimersToNextTimerAsync()
  expect(jest.getTimerCount()).toBe(1)
  stop()
  expect(jest.getTimerCount()).toBe(0)
})

test('SIGTERM drains a live upgraded connection before HTTP shutdown', async () => {
  jest.useRealTimers()
  const { createServer } = await import('node:http')
  const { once } = await import('node:events')
  const { WebSocket } = await import('ws')
  const { startWebSocket, closeWebSocket } = await import('../../src/websocket.js')
  const server = createServer()
  startWebSocket(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('missing address')
  const socket = new WebSocket('ws://127.0.0.1:' + address.port + '/ws')
  await once(socket, 'open')
  const processLike = new EventEmitter()
  const noop = () => {}
  const stopped = new Promise<number>(exit => registerLifecycle(server, {
    processLike, exit, closeWebSocket, stopAudit: noop, stopMonitor: noop,
    closePool: noop, closePgPool: noop, closeRedis: noop
  }))
  let timeout: NodeJS.Timeout | undefined
  try {
    processLike.emit('SIGTERM')
    const deadline = new Promise(resolve => { timeout = setTimeout(() => resolve('stalled'), 1000) })
    expect(await Promise.race([stopped, deadline])).toBe(0)
  } finally {
    clearTimeout(timeout)
    socket.terminate()
  }
})

test('forced exit only after 30s if HTTP never drains', async () => {
  const processLike = new EventEmitter()
  const exit = jest.fn()
  const noop = () => {}
  registerLifecycle({ close: noop }, {
    processLike, exit, closeWebSocket: noop, stopAudit: noop, stopMonitor: noop,
    closePool: noop, closePgPool: noop, closeRedis: noop
  })
  processLike.emit('SIGINT')
  await jest.advanceTimersByTimeAsync(29_999)
  expect(exit).not.toHaveBeenCalled()
  await jest.advanceTimersByTimeAsync(1)
  expect(exit).toHaveBeenCalledWith(1)
})

test('rejections are redacted and counted without shutdown', async () => {
  const processLike = new EventEmitter(), exit = jest.fn(), noop = () => {}
  const log = jest.spyOn(logger, 'error').mockImplementation(() => logger)
  registerLifecycle(null, { processLike, exit, closeWebSocket: noop, stopAudit: noop,
    stopMonitor: noop, closePool: noop, closePgPool: noop, closeRedis: noop })
  for (let i = 0; i < 2; i++) processLike.emit('unhandledRejection', Error('token=never-log'))
  await jest.advanceTimersByTimeAsync(31000)
  expect(exit).not.toHaveBeenCalled()
  expect(log).toHaveBeenLastCalledWith('unhandledRejection', expect.objectContaining({ count: 2 }))
  expect(JSON.stringify(log.mock.calls)).not.toContain('never-log')
})

test('SIGTERM ends real SSE and aborts the upstream before exit(0)', async () => {
  jest.useRealTimers()
  const { createServer } = await import('node:http')
  const { once } = await import('node:events')
  const { default: express } = await import('express')
  const { createAiRouter } = await import('../../src/routes/ai.js')
  const { requestTimeout } = await import('../../src/middleware/requestTimeout.js')
  const aborted = jest.fn()
  const agentService = {
    async *chatStream(_message: string, _history: unknown, signal: AbortSignal) {
      yield { type: 'token', content: 'hello' }
      await new Promise<void>(resolve => signal.addEventListener('abort', () => { aborted(); resolve() }))
    }
  }
  const server = createServer(express().use(requestTimeout, express.json()).use('/api/v1/ai',
    createAiRouter({ ragService: {} as never, agentService: agentService as never })))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('missing address')
  const processLike = new EventEmitter(), noop = () => {}
  const stopped = new Promise<number>(exit => registerLifecycle(server, { processLike, exit,
    closeWebSocket: noop, stopAudit: noop, stopMonitor: noop, closePool: noop, closePgPool: noop, closeRedis: noop }))
  let timer: NodeJS.Timeout | undefined
  try {
    const response = await fetch('http://127.0.0.1:' + address.port + '/api/v1/ai/agent/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify({ message: 'hi' })
    })
    expect(response.headers.get('content-type')).toContain('text/event-stream')
    processLike.emit('SIGTERM')
    const deadline = new Promise(resolve => { timer = setTimeout(() => resolve('stalled'), 1000) })
    expect(await Promise.race([stopped, deadline])).toBe(0)
    expect(aborted).toHaveBeenCalledTimes(1)
    expect(await response.text()).toContain('hello')
  } finally {
    clearTimeout(timer)
    server.closeAllConnections()
    server.close()
  }
})

test('sticky HTTP connections get 3 seconds before forced drain', async () => {
  const processLike = new EventEmitter(), exit = jest.fn(), noop = () => {}
  const closeAllConnections = jest.fn()
  registerLifecycle({ close: noop, closeAllConnections }, {
    shutdownTimeoutMs: 4000, processLike, exit, closeWebSocket: noop, stopAudit: noop,
    stopMonitor: noop, closePool: noop, closePgPool: noop, closeRedis: noop
  })
  processLike.emit('SIGINT')
  await jest.advanceTimersByTimeAsync(2999)
  expect(closeAllConnections).not.toHaveBeenCalled()
  await jest.advanceTimersByTimeAsync(1)
  expect(closeAllConnections).toHaveBeenCalledTimes(1)
  expect(exit).not.toHaveBeenCalled()
  await jest.advanceTimersByTimeAsync(1000)
  expect(exit).toHaveBeenCalledWith(1)
})
