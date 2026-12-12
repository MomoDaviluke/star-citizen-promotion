import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import { memorySessionRedis } from '../../fixtures/aiSessionRedis.js'
import { SessionStore } from '../../../src/services/ai/sessionStore.js'
import { ProfileEngine } from '../../../src/services/ai/profileEngine.js'
import { RagService } from '../../../src/services/ai/ragService.js'
import type { ChatMessage } from '../../../src/services/ai/providers/types.js'
import { RecruiterService } from '../../../src/services/ai/recruiterService.js'

describe('RecruiterService', () => {
  let mockRagService: any
  let mockSessionStore: any
  let mockProfileEngine: any
  let service: RecruiterService

  beforeEach(() => {
    mockRagService = {
      query: jest.fn().mockResolvedValue({
        content: '欢迎加入!',
        sources: [{ content: '公会信息', sourceType: 'guild_info', sourceId: '1' }],
      }),
      queryStream: async function* () { yield '欢'; yield '迎' },
    }
    mockSessionStore = {
      createSession: jest.fn().mockResolvedValue({
        sessionId: 'recruiter:test-uuid',
        data: { messages: [], profile: { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' }, turnCount: 0 },
      }),
      getSession: jest.fn().mockResolvedValue({
        messages: [{ role: 'assistant', content: '欢迎' }],
        profile: { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' },
        turnCount: 0,
      }),
      appendTurn: jest.fn(async (_key, _q, _a, extract) => ({
        profile: extract({ playStyle: [], shipPref: [], skillLevel: '', timeCommit: '' }),
        turnCount: 1,
      })),
    }
    mockProfileEngine = {
      extract: jest.fn().mockReturnValue({ playStyle: ['pvp'], timeCommit: '', shipPref: [], skillLevel: '' }),
    }
    service = new RecruiterService(mockRagService, mockSessionStore, mockProfileEngine)
  })

  it('initSession 应创建会话并返回欢迎消息', async () => {
    const result = await service.initSession()
    expect(result.sessionId).toBe('recruiter:test-uuid')
    expect(result.welcome).toBeDefined()
    expect(mockSessionStore.createSession).toHaveBeenCalled()
  })

  it('chat 应追加用户消息 + 调用 RAG + 更新画像', async () => {
    const result = await service.chat('recruiter:test-uuid', '我喜欢 PVP')
    expect(result.content).toBe('欢迎加入!')
    expect(mockSessionStore.appendTurn).toHaveBeenCalledWith(
      'recruiter:test-uuid', '我喜欢 PVP', '欢迎加入!', expect.any(Function), undefined
    )
    expect(mockRagService.query).toHaveBeenCalled()
    expect(mockProfileEngine.extract).toHaveBeenCalled()
    expect(result.profile.playStyle).toEqual(['pvp'])
    expect(result.turnCount).toBe(1)
  })

  it('chat 会话不存在时应抛出错误', async () => {
    mockSessionStore.getSession.mockResolvedValue(null)
    await expect(service.chat('recruiter:bad', 'hi')).rejects.toThrow(/Session not found/)
  })

  it('chatStream 应流式返回 token', async () => {
    const tokens: string[] = []
    for await (const token of service.chatStream('recruiter:test-uuid', 'hi')) {
      tokens.push(token)
    }
    expect(tokens).toEqual(['欢', '迎'])
    expect(mockSessionStore.appendTurn).toHaveBeenCalledWith(
      'recruiter:test-uuid', 'hi', '欢迎', expect.any(Function), undefined
    )
  })

  it('getSuggestions 应基于画像返回推荐问题', async () => {
    mockSessionStore.getSession.mockResolvedValue({
      messages: [],
      profile: { playStyle: ['pvp'], timeCommit: '', shipPref: [], skillLevel: '' },
      turnCount: 0,
    })
    const result = await service.getSuggestions('recruiter:test-uuid')
    expect(result.suggestions).toBeInstanceOf(Array)
    expect(result.suggestions.length).toBeGreaterThan(0)
  })

  it('getSuggestions 3 轮后应包含申请引导', async () => {
    mockSessionStore.getSession.mockResolvedValue({
      messages: [],
      profile: { playStyle: ['pvp'], timeCommit: '每周10小时', shipPref: [], skillLevel: '' },
      turnCount: 3,
    })
    const result = await service.getSuggestions('recruiter:test-uuid')
    expect(result.suggestions).toContain('提交申请')
  })
})

describe('RecruiterService 完整轮次', () => {
  function fixture() {
    const redis = memorySessionRedis()
    const store = new SessionStore(redis)
    const prompts: ChatMessage[][] = []
    const llm = {
      chat: async (messages: ChatMessage[]) => {
        prompts.push(messages)
        return { content: '回答：' + messages.at(-1)!.content }
      },
      chatStream: async function* (messages: ChatMessage[]) {
        prompts.push(messages)
        yield '回答：'
        yield messages.at(-1)!.content
      },
    }
    const rag = new RagService({ search: async () => [] } as any, llm as any)
    const service = new RecruiterService(rag, store, new ProfileEngine())
    const peer = new RecruiterService(rag, new SessionStore(redis), new ProfileEngine())
    return { store, prompts, llm, service, peer }
  }

  it.each(['chat', 'chatStream'])('%s 首轮只含一次当前问题，重复提问保留历史', async mode => {
    const { store, prompts, service } = fixture()
    const { sessionId } = await service.initSession()
    for (let i = 0; i < 2; i++) {
      if (mode === 'chat') await service.chat(sessionId, '探索')
      else for await (const token of service.chatStream(sessionId, '探索')) expect(token).toBeTruthy()
      expect(prompts[i].filter(m => m.role === 'user')).toHaveLength(i + 1)
      expect(prompts[i].at(-1)).toEqual({ role: 'user', content: '探索' })
    }
    expect((await store.getSession(sessionId))?.turnCount).toBe(2)
  })

  it('并发对话按完成顺序成对保存，冲突重试不重复调用模型或覆盖画像', async () => {
    const { store, prompts, service, peer } = fixture()
    const { sessionId } = await service.initSession()
    const results = await Promise.all([service.chat(sessionId, '探索'), peer.chat(sessionId, '贸易')])
    const saved = await store.getSession(sessionId)
    expect(saved?.turnCount).toBe(2)
    expect(results.map(r => r.turnCount).sort()).toEqual([1, 2])
    expect(saved?.profile.playStyle.sort()).toEqual(['exploration', 'trade'])
    expect(prompts).toHaveLength(2)
    const history = saved!.messages.slice(1)
    expect(history.map(m => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    for (const i of [0, 2]) expect(history[i + 1].content).toBe('回答：' + history[i].content)
  })

  it('中止、流中断或消费者提前结束不留半轮、画像或重试残影', async () => {
    const { service, store, prompts, llm } = fixture()
    const { sessionId } = await service.initSession()
    const original = await store.getSession(sessionId)
    const ctrl = new AbortController()
    const stream = service.chatStream(sessionId, '探索', ctrl.signal)
    await stream.next()
    ctrl.abort()
    await expect(stream.next()).rejects.toMatchObject({ name: 'AbortError' })
    const closed = service.chatStream(sessionId, '探索')
    await closed.next()
    await closed.return()
    llm.chatStream = async function* () { yield '部分'; throw new Error('断流') }
    const failed = service.chatStream(sessionId, '探索')
    await failed.next()
    await expect(failed.next()).rejects.toThrow('断流')
    expect(await store.getSession(sessionId)).toEqual(original)
    await service.chat(sessionId, '探索')
    expect(prompts.at(-1)!.filter(m => m.role === 'user')).toHaveLength(1)
  })

  it('空白回复既不报告成功，也不写入会话', async () => {
    const { service, store, llm } = fixture()
    const { sessionId } = await service.initSession()
    const original = await store.getSession(sessionId)
    llm.chat = async () => ({ content: ' ' })
    await expect(service.chat(sessionId, '探索')).rejects.toThrow('Empty recruiter response')
    expect(await store.getSession(sessionId)).toEqual(original)
  })

  it('保存完整的最后六轮，轮次总数不截断', async () => {
    const { store, service } = fixture()
    const { sessionId } = await service.initSession()
    for (let i = 1; i <= 8; i++) await service.chat(sessionId, String(i))
    const saved = await store.getSession(sessionId)
    expect(saved?.turnCount).toBe(8)
    expect(saved?.messages).toHaveLength(12)
    expect(saved?.messages[0]).toEqual({ role: 'user', content: '3' })
    expect(saved?.messages.at(-1)).toEqual({ role: 'assistant', content: '回答：8' })
  })
})
