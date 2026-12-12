/**
 * @file 招募官会话存储
 * @description 基于 Redis 的会话管理,存储消息历史 + 画像,24h TTL,6 轮历史窗口
 * @module server/services/ai/sessionStore
 */

import { randomUUID } from 'node:crypto'
import type { ChatMessage } from './providers/types.js'

export interface UserProfile {
  playStyle: string[]
  timeCommit: string
  shipPref: string[]
  skillLevel: string
}

export interface SessionData {
  messages: ChatMessage[]
  profile: UserProfile
  turnCount: number
}

const DEFAULT_PROFILE: UserProfile = {
  playStyle: [],
  timeCommit: '',
  shipPref: [],
  skillLevel: '',
}

const SESSION_TTL = 86400 // 24 小时
const MAX_HISTORY_MESSAGES = 12 // 最近 6 轮(每轮 user+assistant)

const MAX_WRITE_ATTEMPTS = 16

export interface RedisLike {
  get(key: string): Promise<string | null>
  set(key: string, value: string, mode: 'EX', ttl: number): Promise<string>
  compareAndSet(key: string, expected: string, value: string, ttl: number): Promise<boolean>
}

function parseSession(raw: string | null): SessionData | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as SessionData
  } catch {
    return null
  }
}

export class SessionStore {
  constructor(private redis: RedisLike) {}

  async createSession(welcomeMessage: string): Promise<{ sessionId: string; data: SessionData }> {
    const sessionId = `recruiter:${randomUUID()}`
    const data: SessionData = {
      messages: [{ role: 'assistant', content: welcomeMessage }],
      profile: { ...DEFAULT_PROFILE },
      turnCount: 0,
    }
    await this.redis.set(sessionId, JSON.stringify(data), 'EX', SESSION_TTL)
    return { sessionId, data }
  }

  async getSession(sessionId: string): Promise<SessionData | null> {
    return parseSession(await this.redis.get(sessionId))
  }

  /** 冲突时仅在最新快照上重做纯数据变更，不重复调用模型。 */
  private async mutate(
    sessionId: string,
    apply: (data: SessionData) => void,
    signal?: AbortSignal
  ): Promise<SessionData> {
    for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
      signal?.throwIfAborted()
      const expected = await this.redis.get(sessionId)
      signal?.throwIfAborted()
      const data = parseSession(expected)
      if (!expected || !data) throw new Error(`Session not found: ${sessionId}`)

      apply(data)
      data.messages = data.messages.slice(-MAX_HISTORY_MESSAGES)
      if (await this.redis.compareAndSet(sessionId, expected, JSON.stringify(data), SESSION_TTL)) {
        return data
      }
    }
    throw new Error('Session update conflict')
  }

  /** 只在模型正常完成后提交整轮，保持问答相邻并在最新画像上提取偏好。 */
  async appendTurn(
    sessionId: string,
    question: string,
    answer: string,
    extract: (profile: UserProfile) => UserProfile,
    signal?: AbortSignal
  ): Promise<SessionData> {
    return this.mutate(sessionId, data => {
      data.messages.push({ role: 'user', content: question }, { role: 'assistant', content: answer })
      data.profile = extract(data.profile)
      data.turnCount += 1
    }, signal)
  }

  async appendMessage(sessionId: string, message: ChatMessage): Promise<SessionData> {
    return this.mutate(sessionId, data => {
      data.messages.push(message)
      if (message.role === 'user') data.turnCount += 1
    })
  }

  async updateProfile(sessionId: string, updates: Partial<UserProfile>): Promise<SessionData> {
    return this.mutate(sessionId, data => {
      data.profile = { ...data.profile, ...updates }
    })
  }
}
