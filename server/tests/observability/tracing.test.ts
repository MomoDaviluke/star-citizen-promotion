import { createServer } from 'node:http'
import { once } from 'node:events'
import express from 'express'
import request from 'supertest'
import { initTracing, shutdownTracing, tracingMiddleware, withSpan, getTraceContext } from '../../src/observability/tracing.js'
import { requestId } from '../../src/middleware/requestId.js'

test('OTLP HTTP JSON preserves W3C ancestry across concurrent async requests and flushes at shutdown', async () => {
  const spans = []
  const collector = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    for (const resource of JSON.parse(body).resourceSpans) {
      for (const scope of resource.scopeSpans) spans.push(...scope.spans)
    }
    res.end('{}')
  }).listen(0, '127.0.0.1')
  await once(collector, 'listening')
  try {
    const app = express().use(tracingMiddleware, requestId)
    app.get('/', async (_req, res) => {
      const child = await withSpan('mysql.query', {}, async () => {
        await new Promise(resolve => setImmediate(resolve))
        return getTraceContext()
      })
      res.json(child)
    })
    expect((await request(app).get('/')).headers['x-trace-id']).toBeUndefined()
    await initTracing({ endpoint: 'http://127.0.0.1:' + collector.address().port })
    await Promise.all(['a','b'].map(async digit => {
      const id = digit.repeat(32)
      const res = await request(app).get('/').set('traceparent', '00-' + id + '-1234567890abcdef-01')
      expect(res.headers['x-request-id']).toBeTruthy()
      expect(res.headers['x-trace-id']).toBe(id)
      expect(res.body.traceId).toBe(id)
    }))
    await shutdownTracing()
    expect(spans).toHaveLength(6)
    for (const child of spans.filter(span => span.name === 'mysql.query')) {
      const parent = spans.find(span => span.spanId === child.parentSpanId)
      expect(parent.name).toBe('Express')
      expect(spans.find(span => span.spanId === parent.parentSpanId)).toMatchObject({
        traceId: child.traceId, parentSpanId: '1234567890abcdef', kind: 2
      })
    }
    expect(getTraceContext()).toEqual({})
  } finally {
    await shutdownTracing()
    collector.close()
  }
})
