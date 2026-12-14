import request from 'supertest'
import { createApp } from '../src/app.js'

test('independent apps mount health and error handlers without starting servers', async () => {
  const first = createApp()
  const second = createApp()
  expect(first.app).not.toBe(second.app)
  expect(first.monitorScheduler).not.toBe(second.monitorScheduler)
  expect(first.metricsCollector).not.toBe(second.metricsCollector)
  await request(first.app).get('/health/live').expect(200)
  await request(second.app).get('/missing').expect(404)
})
