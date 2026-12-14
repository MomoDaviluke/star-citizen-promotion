import { jest } from '@jest/globals'

it.each(['', 'https://example.org'])('restricts production origins with FRONTEND_URL=%s', async frontend => {
  const original = process.env
  try {
    process.env = { ...original, NODE_ENV: 'production', DISPOSABLE_MYSQL: 'yes', JWT_SECRET: 'x'.repeat(32),
      DB_PASSWORD: 'fixture', ALLOWED_ORIGINS: '', FRONTEND_URL: frontend }
    await jest.isolateModulesAsync(async () => {
      const { config } = await import('../src/config/index.js')
      expect(config.cors.allowedOrigins).toEqual(frontend ? [frontend] : [])
    })
  } finally {
    process.env = original
  }
})

it.each([true, false])('redacts production health for database=%s', async database => {
  const { healthResponse } = await import('../src/utils/health.js')
  const checks = { database, poolStatus: { total: 7 } }
  expect(healthResponse(checks, 'production')).toEqual({
    status: database ? 'ok' : 'degraded', timestamp: expect.any(String)
  })
  expect(healthResponse(checks, 'test')).toMatchObject({ checks, uptime: expect.any(Number) })
})
