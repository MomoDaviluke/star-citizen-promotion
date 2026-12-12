/**
 * @file 转化埋点路由测试
 * @description 测试 /api/v1/analytics 路由的事件接收、白名单校验与日志写入
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'
import request from 'supertest'
import express from 'express'

const mockLoggerInfo = jest.fn()
const mockLoggerWarn = jest.fn()

// mock logger，断言事件写入结构化日志
jest.unstable_mockModule('../../src/utils/logger.js', () => ({
  __esModule: true,
  default: {
    info: mockLoggerInfo,
    warn: mockLoggerWarn,
    error: jest.fn()
  }
}))

const { default: analyticsRouter } = await import('../../src/routes/analytics.js')

function createApp() {
  const app = express()
  app.use(express.json())
  app.use('/api/v1/analytics', analyticsRouter)
  app.use((err: any, _req: any, res: any, _next: any) => {
    res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || '服务器内部错误'
    })
  })
  return app
}

describe('POST /api/v1/analytics', () => {
  let app: express.Express

  beforeEach(() => {
    jest.clearAllMocks()
    app = createApp()
  })

  it('应接收合法的单个事件并返回 204', async () => {
    const res = await request(app)
      .post('/api/v1/analytics')
      .send({ event: 'page_view', properties: { path: '/', ts: Date.now() } })

    expect(res.status).toBe(204)
    expect(mockLoggerInfo).toHaveBeenCalled()
  })

  it.each(['recruiter', 'agent'])('%s：每次真实发送记录一次尝试和一个结果，接收端均返回 204', async (mode) => {
    const events = ['attempt', 'turn', 'attempt', 'fail', 'attempt', 'cancel'].map((suffix) => ({
      event: `${mode}_chat_${suffix}`,
      properties: suffix === 'turn' ? { messageLength: 6 } : {},
      ts: 1234
    }))
    for (const item of events) {
      const response = await request(app).post('/api/v1/analytics').send(item)
      expect(response.status).toBe(204)
    }
    expect(mockLoggerInfo).toHaveBeenCalledTimes(events.length)
    events.forEach((event, index) => {
      expect(mockLoggerInfo).toHaveBeenNthCalledWith(index + 1, 'Analytics event received',
        expect.objectContaining({ count: 1, events: [{ event: event.event }] }))
    })
  })

  it('旧客户端的 URL、资料、任意属性和请求头不写日志', async () => {
    const result = await request(app).post('/api/v1/analytics').set('User-Agent', 'private')
      .send({ event: 'page_view', properties: { path: '/join?ai_profile=private', email: 'qa@example.invalid' }, ts: 'private' })
    expect(result.status).toBe(204)
    expect(mockLoggerInfo).toHaveBeenCalledWith('Analytics event received', { count: 1, events: [{ event: 'page_view' }] })
  })

  it('应接收批量事件数组', async () => {
    const res = await request(app)
      .post('/api/v1/analytics')
      .send([
        { event: 'page_view', properties: { path: '/' } },
        { event: 'application_submit_success', properties: { experience: '3年' } }
      ])

    expect(res.status).toBe(204)
    expect(mockLoggerInfo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ count: 2 })
    )
  })

  it('白名单外的事件应返回 400', async () => {
    const res = await request(app)
      .post('/api/v1/analytics')
      .send({ event: 'hack_event', properties: {} })

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
    expect(mockLoggerInfo).not.toHaveBeenCalled()
  })

  it('缺少 event 字段应返回 400', async () => {
    const res = await request(app)
      .post('/api/v1/analytics')
      .send({ properties: { path: '/' } })

    expect(res.status).toBe(400)
  })

  it('请求体既非对象也非数组应返回 400', async () => {
    const res = await request(app).post('/api/v1/analytics').send('not-json')

    expect(res.status).toBe(400)
  })

  it('空数组应返回 400（无有效事件）', async () => {
    const res = await request(app).post('/api/v1/analytics').send([])

    expect(res.status).toBe(400)
  })

  it('batch 中任一事件非法应整体拒绝 400', async () => {
    const res = await request(app)
      .post('/api/v1/analytics')
      .send([
        { event: 'page_view' },
        { event: 'unknown_event' }
      ])

    expect(res.status).toBe(400)
    expect(mockLoggerInfo).not.toHaveBeenCalled()
  })
})
