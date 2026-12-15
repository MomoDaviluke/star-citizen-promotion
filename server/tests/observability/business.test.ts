import { jest } from '@jest/globals'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import request from 'supertest'
import { createApp } from '../../src/app.js'
import { createPool, closePool, queryWithTiming } from '../../src/database/pool.js'
import { CircuitBreaker } from '../../src/utils/circuitBreaker.js'
import { startWebSocket, closeWebSocket } from '../../src/websocket.js'
import { TokenBudget } from '../../src/services/ai/tokenBudget.js'
import { LlmService } from '../../src/services/ai/llmService.js'

test('business events reach the HTTP scrape with bounded labels', async () => {
  const pool = await createPool()
  jest.spyOn(pool, 'query').mockResolvedValue([[], []])
  jest.spyOn(pool, 'getConnection').mockResolvedValue({
    execute: async sql => [sql.includes('GET_LOCK') ? [{ acquired: 1 }] :
      sql.includes('SELECT id, status') ? [{ status: 'pending', created_at: new Date() }] : []],
    beginTransaction() {}, commit() {}, rollback() {}, release() {}
  })
  const { app, metricsCollector } = createApp()
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const api = request(server)
  const scrape = async () => (await api.get('/metrics').expect(200)).text
  await startWebSocket(server)
  const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/ws')
  try {
    await once(ws, 'open')
    await queryWithTiming('SELECT ?', [1], { slowThreshold: -1 })
    await api.get('/api/settings').expect(200)
    await api.get('/api/v1/settings').expect('X-Cache', 'HIT')
    await api.post('/api/v1/applications').send({ name: 'Test', email: 'sample' + '@example.com' }).expect(201)
    await api.post('/api/v1/applications').send({}).expect(400)
    const circuit = new CircuitBreaker({ name: 'probe', failureThreshold: 1, cooldownMs: 0 })
    await expect(circuit.execute(async () => { throw Error('fail') })).rejects.toThrow()
    const llm = new LlmService({ chat: {
      name: 'chat', chat: async () => ({ content: 'ok' }),
      async *chatStream() { yield ''; yield 'a'; yield 'b' }
    } }, { get: async () => null, set: async () => {} })
    await llm.chat([])
    for await (const token of llm.chatStream([])) expect(token).toBeTruthy()
    const output = await scrape()
    const quota = new TokenBudget(2, 0)
    const now = jest.spyOn(Date, 'now')
    await quota.acquire()
    expect(await scrape()).toContain('llm_daily_quota_ratio{resource="requests"} 1')
    now.mockReturnValue(new Date().getTime() + 86400000)
    expect(await scrape()).not.toContain('llm_daily_quota_ratio{resource="requests"} 1')
    now.mockRestore()
    for (const sample of [
      'db_slow_queries_total 1', 'circuit_breaker_state{name="probe"} 2',
      'cache_requests_total{result="miss"} 1', 'cache_requests_total{result="hit"} 1',
      'llm_requests_total{provider="chat",status="success"} 2',
      'llm_first_token_duration_seconds_count{provider="chat"} 1',
      'ws_active_connections 1', 'applications_submitted_total 1',
      'deprecated_api_requests_total{route="/api/settings"} 1'
    ]) expect(output.split('\n')).toContain(sample)
    ws.close()
    await once(ws, 'close')
    circuit.getState()
    expect(await scrape()).toContain('circuit_breaker_state{name="probe"} 1')
    circuit.reset()
    expect(await scrape()).toContain('circuit_breaker_state{name="probe"} 0')
    expect(await scrape()).toContain('ws_active_connections 0')
  } finally {
    ws.terminate()
    await closeWebSocket()
    server.close()
    metricsCollector.stop()
    jest.restoreAllMocks()
    await closePool()
  }
})
