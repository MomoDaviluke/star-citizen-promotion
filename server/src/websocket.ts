import { wsConnections } from './observability/metrics.js'
import { legacySession, resolveActiveSession } from './services/activeSession.js'
/**
 * @file WebSocket 服务
 * @description 基于 ws 库的 WebSocket 实时通信服务
 *              包含连接速率限制、心跳检测和认证机制
 * @module server/websocket
 */

import { Server as HttpServer, IncomingMessage } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import proxyAddr from 'proxy-addr'
import { trustProxy } from './config/proxy.js'
import { queryOne } from './database/pool.js'
import { verifyToken } from './utils/jwt.js'
import logger from './utils/logger.js'

import { createWsEventBus, LocalWsEventBus, type WsEventBus } from './services/wsEventBus.js'

let bus: WsEventBus = new LocalWsEventBus()

interface ClientInfo {
  ws: WebSocket
  authenticating?: boolean
  tokenFamily: string | null
  sessionId: string | null
  userId: string | null
  isAlive: boolean
  connectedAt: string
}

interface ConnectionAttempt {
  count: number
  firstAttempt: number
}

let wss: WebSocketServer | null = null
const clients = new Map<string, ClientInfo>()
const recentlyRevoked = new Map<string, number>()

function closeRevoked(id: string, client: ClientInfo): void {
  clients.delete(id)
  wsToClientId.delete(client.ws)
  client.ws.close(4001, 'Session revoked')
}

/** WebSocket 实例到 clientId 的反向映射，用于 O(1) 心跳检测 */
const wsToClientId = new Map<WebSocket, string>()

// 连接速率限制：每个 IP 每分钟最多 10 次连接
const connectionAttempts = new Map<string, ConnectionAttempt>()
const RATE_LIMIT_WINDOW = 60 * 1000 // 1 分钟
const RATE_LIMIT_MAX = 10 // 最大连接次数

/**
 * 检查 IP 是否超出连接速率限制
 * @param ip 客户端 IP 地址
 * @returns 是否允许连接
 */
function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const attempt = connectionAttempts.get(ip)

  if (!attempt) {
    connectionAttempts.set(ip, { count: 1, firstAttempt: now })
    return true
  }

  // 检查时间窗口是否过期
  if (now - attempt.firstAttempt > RATE_LIMIT_WINDOW) {
    connectionAttempts.set(ip, { count: 1, firstAttempt: now })
    return true
  }

  // 检查是否超出限制
  if (attempt.count >= RATE_LIMIT_MAX) {
    logger.warn('WebSocket 连接速率超限', { ip, count: attempt.count })
    return false
  }

  attempt.count++
  return true
}

/**
 * 清理过期的连接速率记录
 * @description 每 5 分钟清理一次，防止内存泄漏
 */
function cleanupRateLimitRecords(): void {
  const now = Date.now()
  for (const [ip, attempt] of connectionAttempts) {
    if (now - attempt.firstAttempt > RATE_LIMIT_WINDOW * 2) {
      connectionAttempts.delete(ip)
    }
  }
}

export function startWebSocket(server: HttpServer, events = createWsEventBus()) {
  bus = events
  const ready = bus.start({ sessionRevoke: revokeDevicesLocal, revoke: revokeLocal, user: sendLocal, broadcast: broadcastLocal })
  wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 1024 * 100
  })

  // 定期清理速率限制记录
  const rateLimitCleanup = setInterval(cleanupRateLimitRecords, 5 * 60 * 1000)

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const clientIp = proxyAddr(req, trustProxy) || 'unknown'

    // 连接速率限制检查
    if (!checkRateLimit(clientIp)) {
      logger.warn('WebSocket 连接被拒绝：速率超限', { ip: clientIp })
      ws.close(1008, '连接速率超限')
      return
    }

    logger.info('WebSocket 客户端连接', { ip: clientIp })

    const clientId = Date.now().toString(36) + Math.random().toString(36).slice(2)

    const client: ClientInfo = {
      ws,
      tokenFamily: null,
      sessionId: null,
      userId: null,
      isAlive: true,
      connectedAt: new Date().toISOString()
    }

    clients.set(clientId, client)
    wsConnections.inc()
    wsToClientId.set(ws, clientId)

    ws.on('pong', () => {
      client.isAlive = true
    })

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString())
        if (!isValidMessage(message)) {
          logger.warn('WebSocket 收到非法消息类型', { clientId, messageType: (message as Record<string, unknown>)?.type })
          safeSend(ws, JSON.stringify({ type: 'error', message: '消息类型不合法' }))
          return
        }
        handleMessage(clientId, message)
      } catch (err) {
        logger.warn('WebSocket 消息解析失败', { error: (err as Error).message, clientId })
        safeSend(ws, JSON.stringify({ type: 'error', message: '无效的消息格式' }))
      }
    })

    ws.on('close', () => {
      wsConnections.dec()
      logger.info('WebSocket 客户端断开', { clientId, userId: client.userId })
      clients.delete(clientId)
      wsToClientId.delete(ws)
    })

    ws.on('error', (err) => {
      logger.error('WebSocket 错误', { error: err.message, clientId })
      clients.delete(clientId)
      wsToClientId.delete(ws)
    })

    safeSend(ws, JSON.stringify({
      type: 'connected',
      data: { clientId, timestamp: new Date().toISOString() }
    }))
  })

  const heartbeat = setInterval(() => {
    if (!wss) return
    for (const ws of wss.clients) {
      const clientId = wsToClientId.get(ws)
      if (!clientId) continue
      const client = clients.get(clientId)
      if (!client) continue
      if (!client.isAlive) {
        logger.info('WebSocket 心跳超时，断开连接', { clientId })
        ws.terminate()
        clients.delete(clientId)
        wsToClientId.delete(ws)
        continue
      }
      client.isAlive = false
      ws.ping()
    }
  }, 30000)

  wss.on('close', () => {
    clearInterval(heartbeat)
    clearInterval(rateLimitCleanup)
    for (const [, client] of clients) {
      client.ws.close(1001, '服务器关闭')
    }
    clients.clear()
    wsToClientId.clear()
    connectionAttempts.clear()
  })

  logger.info('🔌 WebSocket 服务已启动，路径: /ws')
  return ready
}

/**
 * 允许的 WebSocket 消息类型
 */
const ALLOWED_MESSAGE_TYPES = ['auth', 'ping']

interface WSMessage {
  type: string
  data?: { token?: string; [key: string]: unknown }
}

/**
 * 验证 WebSocket 消息结构
 * @description 确保消息类型在允许列表中，且 data 为对象或 undefined
 */
function isValidMessage(message: unknown): message is WSMessage {
  if (typeof message !== 'object' || message === null) {
    return false
  }
  const msg = message as WSMessage
  if (typeof msg.type !== 'string') {
    return false
  }
  if (!ALLOWED_MESSAGE_TYPES.includes(msg.type)) {
    return false
  }
  if (msg.data !== undefined && (typeof msg.data !== 'object' || msg.data === null)) {
    return false
  }
  return true
}

function safeSend(ws: WebSocket, data: string): void {
  if (ws.readyState !== WebSocket.OPEN) return
  try {
    ws.send(data)
  } catch (error) {
    logger.warn('WebSocket 发送失败', { error: error instanceof Error ? error.message : String(error) })
  }
}

function rememberRevoke(userId: string): void {
  const now = Date.now()
  for (const [id, timestamp] of recentlyRevoked) {
    if (now - timestamp <= 60_000) break
    recentlyRevoked.delete(id)
  }
  recentlyRevoked.delete(userId)
  if (recentlyRevoked.size >= 10_000) recentlyRevoked.delete(recentlyRevoked.keys().next().value!)
  recentlyRevoked.set(userId, now)
}

function revokeDevicesLocal(userId: string, sessionIds: string[], tokenFamily?: string) {
  if (tokenFamily) rememberRevoke('family:' + tokenFamily)
  const ids = new Set(sessionIds)
  for (const sid of ids) rememberRevoke('sid:' + sid)
  for (const [id, client] of clients) {
    if (client.userId === userId && ((tokenFamily && client.tokenFamily === tokenFamily) ||
        (client.sessionId && ids.has(client.sessionId)))) closeRevoked(id, client)
  }
}

export async function disconnectDeviceSessions(userId: string, sessionIds: string[], tokenFamily?: string) {
  await bus.publishSessionRevoke(userId, sessionIds, tokenFamily)
}

function revokeLocal(userId: string): void {
  rememberRevoke(userId)
  for (const [id, client] of clients) {
    if (client.userId === userId) closeRevoked(id, client)
  }
}

function handleMessage(clientId: string, message: WSMessage): void {
  const client = clients.get(clientId)
  if (!client) return

  switch (message.type) {
    case 'auth':
      void handleAuth(clientId, message.data).catch(error => logger.warn('WebSocket 认证异常', { error }))
      break
    case 'ping':
      safeSend(client.ws, JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }))
      break
    default:
      logger.debug('收到未处理的消息类型', { type: message.type, clientId })
  }
}

async function handleAuth(clientId: string, data?: { token?: string }): Promise<void> {
  const client = clients.get(clientId)
  if (!client || client.authenticating || client.ws.readyState !== WebSocket.OPEN) return

  // 验证 token 字段类型，防止非字符串输入
  if (typeof data?.token !== 'string' || !data.token) {
    safeSend(client.ws, JSON.stringify({
      type: 'auth_error',
      data: { message: '认证令牌格式无效' }
    }))
    client.ws.close(4001, 'Authentication failed')
    return
  }

  client.authenticating = true
  try {
    const decoded = verifyToken(data.token)
    const startedAt = Date.now()
    const user = await queryOne<{ token_version: number }>('SELECT token_version FROM users WHERE id = ?', [decoded.userId])
    const { active, tokenFamily } = decoded.sid ? await resolveActiveSession(decoded.userId, decoded.sid) : legacySession()
    if (!clients.has(clientId) || client.ws.readyState !== WebSocket.OPEN) return
    // 超出撤销记录保留期的查询也不能再用于授权。
    if (Date.now() - startedAt > 60_000 || (recentlyRevoked.get(decoded.userId) ?? 0) >= startedAt ||
        (tokenFamily && (recentlyRevoked.get('family:' + tokenFamily) ?? 0) >= startedAt) ||
        (decoded.sid && (recentlyRevoked.get('sid:' + decoded.sid) ?? 0) >= startedAt)) {
      closeRevoked(clientId, client)
      return
    }
    if (!user || decoded.tokenVersion !== user.token_version || !active) throw new Error('Session revoked')
    client.tokenFamily = tokenFamily
    client.sessionId = decoded.sid ?? null
    client.userId = decoded.userId
    safeSend(client.ws, JSON.stringify({
      type: 'auth_success',
      data: { userId: decoded.userId }
    }))
    logger.info('WebSocket 客户端认证成功', { clientId, userId: decoded.userId })
  } catch {
    safeSend(client.ws, JSON.stringify({
      type: 'auth_error',
      data: { message: '认证令牌无效或已过期' }
    }))
    client.ws.close(4001, 'Authentication failed')
  } finally {
    client.authenticating = false
  }
}

function sendLocal(userId: string, message: Record<string, unknown>): void {
  for (const [, client] of clients) {
    if (client.userId === userId) {
      safeSend(client.ws, JSON.stringify(message))
    }
  }
}

function broadcastLocal(message: Record<string, unknown>): void {
  const data = JSON.stringify(message)
  for (const [, client] of clients) {
    safeSend(client.ws, data)
  }
}

export async function disconnectUserSessions(id: string) {
  revokeLocal(id)
  void bus.publishRevoke(id, false).catch(() => logger.warn('WS 撤销发布失败'))
}
export const sendToUser = (id: string, message: Record<string, unknown>) => bus.publishToUser(id, message)
export const broadcast = (message: Record<string, unknown>) => bus.publishBroadcast(message)

export function closeWebSocket() {
  if (wss) {
    // ws 等待所有客户端断开才发出 close，必须主动启动关闭握手。
    for (const socket of wss.clients) socket.close(1001, '服务器关闭')
    wss.close()
    wss = null
  }
  return bus.close()
}
