import { ApiError } from '../../src/middleware/errorHandler.js'
import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import request from 'supertest'
import express from 'express'
import { createAiRouter, type AiRouterDeps } from '../../src/routes/ai.js'

describe('AI 路由', () => {
  let app: express.Application
  let mockRagService: { query: jest.Mock<AiRouterDeps['ragService']['query']> }

  beforeEach(() => {
    mockRagService = {
      query: jest.fn<AiRouterDeps['ragService']['query']>().mockResolvedValue({ content: '回答', sources: [] }),
    }
    app = express()
    app.use(express.json())
    app.use('/api/v1/ai', createAiRouter({ ragService: mockRagService as unknown as AiRouterDeps['ragService'] }))
  })

  it('returns a UTC retry delay on quota exhaustion', async () => {
    mockRagService.query.mockRejectedValueOnce(Object.assign(new ApiError(429, 'quota'), { code: 'LLM_BUDGET_EXCEEDED' }))
    const response = await request(app).post('/api/v1/ai/retrieve').send({ question: 'test' }).expect(429)
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0)
    expect(Number(response.headers['retry-after'])).toBeLessThanOrEqual(86400)
  })

  it('bounds questions and sends only the last 12 whitelisted history entries', async () => {
    const post = (body: object) => request(app).post('/api/v1/ai/retrieve').send(body)
    await post({ question: 'a'.repeat(501) }).expect(400)
    expect(mockRagService.query).not.toHaveBeenCalled()
    const history = Array.from({ length: 13 }, (_, i) => ({ role: 'user', content: String(i), extra: true }))
    await post({ question: 'q', history: [...history, { role: 'assistant', content: 'a'.repeat(2001) }, { role: 'system', content: 'secret' }] }).expect(200)
    expect(mockRagService.query.mock.calls[0][0].history).toEqual(history.slice(1).map(({ role, content }) => ({ role, content })))
  })

  it('GET /health 应返回 AI 服务状态', async () => {
    const res = await request(app).get('/api/v1/ai/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(res.body).toHaveProperty('providers')
  })

  it('POST /retrieve 应返回检索结果', async () => {
    const res = await request(app)
      .post('/api/v1/ai/retrieve')
      .send({ question: '如何加入?' })
    expect(res.status).toBe(200)
    expect(res.body.content).toBe('回答')
    expect(mockRagService.query).toHaveBeenCalledWith(expect.objectContaining({ question: '如何加入?' }))
  })

  it('POST /retrieve 缺少 question 应返回 400', async () => {
    const res = await request(app).post('/api/v1/ai/retrieve').send({})
    expect(res.status).toBe(400)
  })
})

describe('AI 招募官路由', () => {
  let app: express.Application

  beforeEach(() => {
    const mockRagService = {
      query: jest.fn().mockResolvedValue({ content: '回答', sources: [] }),
    }
    const mockRecruiterService = {
      initSession: jest.fn().mockResolvedValue({ sessionId: 'recruiter:test', welcome: '欢迎' }),
      chatStream: async function* () { yield 'hi' },
      getSuggestions: jest.fn().mockResolvedValue({ suggestions: ['如何加入?'] }),
      sessionStore: { getSession: jest.fn().mockResolvedValue({ profile: { playStyle: [] }, turnCount: 0 }) },
    }
    app = express()
    app.use(express.json())
    app.use('/api/v1/ai', createAiRouter({ ragService: mockRagService, recruiterService: mockRecruiterService } as unknown as AiRouterDeps))
  })

  it('limits retrieval and session creation independently', async () => {
    for (const [path, max] of [['retrieve', 10], ['recruiter/session', 20]] as const) {
      const post = () => request(app).post('/api/v1/ai/' + path).send({ question: 'q' })
      for (let i = 0; i < max; i++) await post().expect(200)
      await post().expect(429)
    }
  })

  it('POST /recruiter/session 应创建会话', async () => {
    const res = await request(app).post('/api/v1/ai/recruiter/session')
    expect(res.status).toBe(200)
    expect(res.body.sessionId).toBe('recruiter:test')
  })

  it('POST /recruiter/chat 缺少 sessionId 应返回 400', async () => {
    const res = await request(app).post('/api/v1/ai/recruiter/chat').send({ message: 'hi' })
    expect(res.status).toBe(400)
  })

  it('POST /recruiter/chat 缺少 message 应返回 400', async () => {
    const res = await request(app).post('/api/v1/ai/recruiter/chat').send({ sessionId: 'x' })
    expect(res.status).toBe(400)
  })

  it('POST /recruiter/chat 消息过长应返回 400', async () => {
    const res = await request(app).post('/api/v1/ai/recruiter/chat').send({
      sessionId: 'x',
      message: 'a'.repeat(501),
    })
    expect(res.status).toBe(400)
  })

  it('POST /recruiter/suggest 应返回推荐问题', async () => {
    const res = await request(app).post('/api/v1/ai/recruiter/suggest').send({ sessionId: 'test' })
    expect(res.status).toBe(200)
    expect(res.body.suggestions).toBeInstanceOf(Array)
    expect(res.headers['cache-control']).toMatch(/no-store/)
  })

  it('POST /recruiter/suggest 缺少 sessionId 应返回 400', async () => {
    const res = await request(app).post('/api/v1/ai/recruiter/suggest')
    expect(res.status).toBe(400)
  })
})
