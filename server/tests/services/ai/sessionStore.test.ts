import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import { memorySessionRedis } from '../../fixtures/aiSessionRedis.js'
import { SessionStore } from '../../../src/services/ai/sessionStore.js'

describe('SessionStore', () => {
  let mockRedis: { get: jest.Mock; set: jest.Mock; compareAndSet: jest.Mock }
  let store: SessionStore

  beforeEach(() => {
    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      compareAndSet: jest.fn().mockResolvedValue(true),
    }
    store = new SessionStore(mockRedis as any)
  })

  it('createSession 应生成 sessionId 并存储空会话', async () => {
    mockRedis.set.mockResolvedValue('OK')
    const session = await store.createSession('欢迎来到测试战队')
    expect(session.sessionId).toMatch(/^recruiter:[a-f0-9-]+$/)
    expect(mockRedis.set).toHaveBeenCalledWith(
      expect.stringContaining('recruiter:'),
      expect.any(String),
      'EX',
      86400
    )
  })

  it('getSession 应返回消息历史数组', async () => {
    mockRedis.get.mockResolvedValue(JSON.stringify({
      messages: [{ role: 'assistant', content: 'hi' }],
      profile: { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' },
      turnCount: 0,
    }))
    const data = await store.getSession('recruiter:test-123')
    expect(data.messages).toHaveLength(1)
    expect(data.messages[0].content).toBe('hi')
  })

  it('getSession 会话不存在时应返回 null', async () => {
    mockRedis.get.mockResolvedValue(null)
    const data = await store.getSession('recruiter:nonexistent')
    expect(data).toBeNull()
  })

  it('appendMessage 应追加消息并更新 turnCount', async () => {
    mockRedis.get.mockResolvedValue(JSON.stringify({
      messages: [],
      profile: { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' },
      turnCount: 0,
    }))
    await store.appendMessage('recruiter:test', { role: 'user', content: 'hello' })
    const savedData = JSON.parse(mockRedis.compareAndSet.mock.calls[0][2])
    expect(savedData.messages).toHaveLength(1)
    expect(savedData.turnCount).toBe(1)
  })

  it('updateProfile 应合并画像字段', async () => {
    mockRedis.get.mockResolvedValue(JSON.stringify({
      messages: [],
      profile: { playStyle: ['pvp'], timeCommit: '', shipPref: [], skillLevel: '' },
      turnCount: 0,
    }))
    await store.updateProfile('recruiter:test', { timeCommit: '每周10小时', shipPref: ['fighter'] })
    const savedData = JSON.parse(mockRedis.compareAndSet.mock.calls[0][2])
    expect(savedData.profile.playStyle).toEqual(['pvp'])
    expect(savedData.profile.timeCommit).toBe('每周10小时')
    expect(savedData.profile.shipPref).toEqual(['fighter'])
  })

  it('trimHistory 应保留最近 6 轮(12 条消息)', async () => {
    const messages = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `msg${i}`,
    }))
    mockRedis.get.mockResolvedValue(JSON.stringify({
      messages,
      profile: { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' },
      turnCount: 10,
    }))
    await store.appendMessage('recruiter:test', { role: 'user', content: 'new' })
    const savedData = JSON.parse(mockRedis.compareAndSet.mock.calls[0][2])
    expect(savedData.messages).toHaveLength(12)
    expect(savedData.messages[11].content).toBe('new')
    expect(savedData.turnCount).toBe(11)
  })

  it('appendMessage 会话不存在时应抛错', async () => {
    mockRedis.get.mockResolvedValue(null)
    await expect(store.appendMessage('recruiter:nonexistent', { role: 'user', content: 'hi' }))
      .rejects.toThrow('Session not found: recruiter:nonexistent')
  })

  it('appendMessage 追加 assistant 消息时 turnCount 不应递增', async () => {
    mockRedis.get.mockResolvedValue(JSON.stringify({
      messages: [],
      profile: { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' },
      turnCount: 5,
    }))
    await store.appendMessage('recruiter:test', { role: 'assistant', content: 'response' })
    const savedData = JSON.parse(mockRedis.compareAndSet.mock.calls[0][2])
    expect(savedData.turnCount).toBe(5)
  })

  it('独立客户端同时追加均可回读，画像与轮次不会互相覆盖', async () => {
    const redis = memorySessionRedis()
    const left = new SessionStore(redis)
    const right = new SessionStore(redis)
    const { sessionId } = await left.createSession('欢迎')
    await Promise.all([
      left.appendMessage(sessionId, { role: 'user', content: '甲' }),
      right.appendMessage(sessionId, { role: 'user', content: '乙' }),
      right.updateProfile(sessionId, { skillLevel: 'beginner' }),
    ])
    const data = await left.getSession(sessionId)
    expect(data?.turnCount).toBe(2)
    expect(data?.messages.map(m => m.content).sort()).toEqual(['欢迎', '甲', '乙'].sort())
    expect(data?.profile.skillLevel).toBe('beginner')
  })

  it('写入竞争期间过期的会话不得被恢复', async () => {
    mockRedis.get.mockResolvedValueOnce(JSON.stringify({
      messages: [], profile: {}, turnCount: 0,
    })).mockResolvedValue(null)
    mockRedis.compareAndSet.mockResolvedValue(false)
    await expect(store.appendMessage('recruiter:expired', { role: 'user', content: '甲' }))
      .rejects.toThrow(/Session not found/)
    expect(mockRedis.compareAndSet).toHaveBeenCalledTimes(1)
    expect(mockRedis.compareAndSet.mock.calls[0][3]).toBe(86400)
    expect(mockRedis.set).not.toHaveBeenCalled()
  })

  it('提交期间取消则停止冲突重试，不再尝试保存', async () => {
    const ctrl = new AbortController()
    mockRedis.get.mockResolvedValue(JSON.stringify({ messages: [], profile: {}, turnCount: 0 }))
    mockRedis.compareAndSet.mockImplementation(async () => { ctrl.abort(); return false })
    await expect(store.appendTurn('recruiter:abort', '甲', '回答', p => p, ctrl.signal))
      .rejects.toMatchObject({ name: 'AbortError' })
    expect(mockRedis.compareAndSet).toHaveBeenCalledTimes(1)
  })
})
