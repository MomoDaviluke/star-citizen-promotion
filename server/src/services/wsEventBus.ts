import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'
import { CircuitBreaker } from '../utils/circuitBreaker.js'
import logger from '../utils/logger.js'
import { sharedRedisEnabled } from './ai/redisClient.js'

type Message = Record<string, unknown>
interface Handlers {
  revoke(id: string): void
  sessionRevoke?(id: string, sessionIds: string[], tokenFamily?: string): void
  user(id: string, message: Message): void
  broadcast(message: Message): void
}
export interface WsEventBus {
  start(handlers: Handlers): Promise<void>
  publishSessionRevoke(id: string, sessionIds: string[], tokenFamily?: string): Promise<void>
  publishRevoke(id: string, local?: boolean): Promise<void>
  publishToUser(id: string, message: Message): Promise<void>
  publishBroadcast(message: Message): Promise<void>
  close(): Promise<void>
}

export class LocalWsEventBus implements WsEventBus {
  protected handlers?: Handlers
  async start(handlers: Handlers) { this.handlers = handlers }
  async publishSessionRevoke(id: string, sessionIds: string[], tokenFamily?: string) { this.handlers?.sessionRevoke?.(id, sessionIds, tokenFamily) }
  async publishRevoke(id: string, local = true) { if (local) this.handlers?.revoke(id) }
  async publishToUser(id: string, message: Message) { this.handlers?.user(id, message) }
  async publishBroadcast(message: Message) { this.handlers?.broadcast(message) }
  async close() { this.handlers = undefined }
}

const channels = { session: 'ws:events:session-revoke', revoke: 'ws:events:revoke', user: 'ws:events:user', broadcast: 'ws:events:broadcast' }

function connection() {
  const client = new Redis(process.env.REDIS_URL!, {
    lazyConnect: true, connectTimeout: 2000, commandTimeout: 2500, maxRetriesPerRequest: 1,
    autoResendUnfulfilledCommands: false,
  })
  client.on('error', () => logger.warn('WS Redis 连接异常'))
  return client
}

interface Publisher {
  publish(channel: string, body: string): Promise<unknown>
  disconnect(): void
}
interface Subscriber {
  on(event: 'ready', handler: () => void): unknown
  on(event: 'message', handler: (channel: string, body: string) => void): unknown
  subscribe(...channels: string[]): Promise<unknown>
  disconnect(): void
}

export class RedisWsEventBus extends LocalWsEventBus {
  private started = false
  private subscribing = false
  private retry?: NodeJS.Timeout
  private readonly instanceId = randomUUID()
  private readonly circuit = new CircuitBreaker({ name: 'ws-pub' })

  constructor(private readonly pub: Publisher = connection(), private readonly sub: Subscriber = connection()) {
    super()
  }

  override async start(handlers: Handlers) {
    this.handlers = handlers
    if (this.started) return
    this.started = true
    this.sub.on('ready', () => { void this.subscribe() })
    this.sub.on('message', (channel, body) => {
      try {
        const { instanceId, id, message } = JSON.parse(body)
        if (instanceId === this.instanceId) return
        if (channel === channels.revoke && typeof id === 'string') this.handlers?.revoke(id)
        if (!message || typeof message !== 'object') return
        if (channel === channels.session && typeof id === 'string' && Array.isArray(message.sessionIds) &&
            message.sessionIds.every((sid: unknown) => typeof sid === 'string')) {
          this.handlers?.sessionRevoke?.(id, message.sessionIds, typeof message.tokenFamily === 'string' ? message.tokenFamily : undefined)
        }
        if (channel === channels.user && typeof id === 'string') this.handlers?.user(id, message)
        if (channel === channels.broadcast) this.handlers?.broadcast(message)
      } catch {
        logger.warn('WS 总线消息无效')
      }
    })
    await this.subscribe()
  }

  private async subscribe() {
    if (!this.handlers || this.subscribing) return
    clearTimeout(this.retry)
    this.subscribing = true
    try {
      await this.sub.subscribe(...Object.values(channels))
    } catch {
      logger.warn('WS 总线订阅失败，保留本地投递')
      if (this.handlers) this.retry = setTimeout(() => void this.subscribe(), 5000).unref()
    } finally {
      this.subscribing = false
    }
  }

  private async publish(channel: string, id?: string, message?: Message) {
    try {
      const payload = JSON.stringify({ instanceId: this.instanceId, id, message })
      await this.circuit.execute(() => this.pub.publish(channel, payload))
    } catch {
      logger.warn('WS 跨节点发布失败', { channel })
    }
  }

  override publishSessionRevoke(id: string, sessionIds: string[], tokenFamily?: string) {
    void super.publishSessionRevoke(id, sessionIds, tokenFamily)
    return this.publish(channels.session, id, { sessionIds, tokenFamily })
  }
  override publishRevoke(id: string, local = true) {
    if (local) void super.publishRevoke(id)
    return this.publish(channels.revoke, id)
  }
  override publishToUser(id: string, message: Message) {
    void super.publishToUser(id, message)
    return this.publish(channels.user, id, message)
  }
  override publishBroadcast(message: Message) {
    void super.publishBroadcast(message)
    return this.publish(channels.broadcast, undefined, message)
  }
  override async close() {
    clearTimeout(this.retry)
    this.pub.disconnect()
    this.sub.disconnect()
    await super.close()
  }
}

export const createWsEventBus = (): WsEventBus => sharedRedisEnabled() ? new RedisWsEventBus() : new LocalWsEventBus()
