import express from 'express'
import request from 'supertest'
import { describe, expect, it, jest } from '@jest/globals'

const log = jest.fn()
jest.unstable_mockModule('../../src/utils/logger.js', () => ({
  default: { info: log, error: log, warn: log }
}))
jest.unstable_mockModule('../../src/config/index.js', () => ({ config: { nodeEnv: 'production' } }))
const { requestId } = await import('../../src/middleware/requestId.js')
const { requestLogger } = await import('../../src/middleware/requestLogger.js')
const { errorHandler, notFoundHandler } = await import('../../src/middleware/errorHandler.js')
const { default: rum } = await import('../../src/routes/rum.js')

describe('structured telemetry', () => {
  const app = express()
  app.use(requestId, express.json(), requestLogger)
  app.post('/legacy/:email', (_req, _res, next) => next(new Error('private-error@example.invalid')))
  app.use('/rum', rum)
  app.use(notFoundHandler)
  app.use(errorHandler)
  it('never records submitted identifiers, headers, driver messages or raw URLs', async () => {
    const response = await request(app).post('/legacy/private@example.invalid?sessionId=private')
      .set('User-Agent', 'private-UA').set('X-Request-Id', 'recruiter:private')
      .send({ receipt: 'b'.repeat(64), reason: 'private-message' })
    expect(response.status).toBe(500)
    expect(log).toHaveBeenCalledWith('请求失败', expect.objectContaining({ route: '/legacy/:email' }))
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|example\.invalid|b{64}/)
  })

  it('only retains validated RUM metric keys and values, not a URL or user agent', async () => {
    const result = await request(app).post('/rum')
      .send({ metric: 'LCP', value: 2100, userAgent: 'private', url: '/join?ai_profile=private' })
    expect(result.status).toBe(204)
    expect(log).toHaveBeenCalledWith('RUM metric received', { count: 1, metrics: [{ metric: 'LCP', value: 2100 }] })
    expect(JSON.stringify(log.mock.calls)).not.toContain('private')
  })
})
