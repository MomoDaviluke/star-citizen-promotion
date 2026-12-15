import { readFileSync } from 'node:fs'
import request from 'supertest'
import { createApp } from '../../src/app.js'
import { generateOpenApiDocument } from '../../src/contracts/openapi.js'
import { schemas } from '../../src/contracts/schemas.js'

test('committed OpenAPI bytes, references and Swagger endpoint match the schema source', async () => {
  const doc = generateOpenApiDocument()
  expect(readFileSync(new URL('../../../docs/openapi.json', import.meta.url), 'utf8'))
    .toBe(JSON.stringify(doc, null, 2) + '\n')
  expect(doc.openapi).toBe('3.1.0')
  expect(Object.keys(doc.paths).length).toBeGreaterThan(40)
  expect(Object.keys(doc.components.securitySchemes)).toEqual(expect.arrayContaining(['cookieAuth','bearerAuth','mcpAuth','refreshCookie']))
  for (const [, name] of JSON.stringify(doc).matchAll(/#\/components\/schemas\/(\w+)/g)) {
    expect(doc.components.schemas[name]).toBeDefined()
  }
  const { app, metricsCollector } = createApp()
  try {
    expect((await request(app).get('/api-docs.json').expect(200)).body).toEqual(doc)
  } finally { metricsCollector.stop() }
})

test('Express responses and receipt validation obey the published contracts', async () => {
  const { app, metricsCollector } = createApp()
  const api = request(app)
  try {
    for (const [path, schema] of [
      ['/health/live', schemas.Live], ['/api/v1/ai/health', schemas.AiHealth], ['/api/v1/mcp', schemas.McpDiscovery]
    ] as const) schema.parse((await api.get(path).expect(200)).body)
    const invalid = await api.post('/api/v1/applications/status').send({ receipt: 'private-value' }).expect(400)
    schemas.Error.parse(invalid.body)
    expect(invalid.body.errors[0].path).toBe('receipt')
    expect(invalid.text).not.toContain('private-value')
    schemas.Error.parse((await api.get('/api/v1/auth/me').expect(401)).body)
    expect(schemas.Receipt.safeParse({ receipt: 'a'.repeat(64) }).success).toBe(true)
  } finally { metricsCollector.stop() }
})

test('pagination inputs match middleware and alert events preserve their payload', () => {
  const doc = generateOpenApiDocument()
  expect(doc.paths['/api/v1/fleet'].get).toMatchObject({ parameters: expect.arrayContaining([
    expect.objectContaining({ name: 'page', schema: { type: 'integer', minimum: 1 } }),
    expect.objectContaining({ name: 'limit' })
  ]) })
  expect(schemas.Search.parse({ page: 2, limit: 50 })).toEqual({ page: 2, limit: 50 })
  expect(schemas.Search.safeParse({ page: 0 }).success).toBe(false)
  const data = { id: 'a', rule: 'cpu', severity: 'warn', status: 'active', metricValue: 90, threshold: 80,
    hitCount: 1, message: 'CPU', createdAt: 1, updatedAt: 1, resolvedAt: null, ackBy: null,
    snapshot: { sample: {}, recentErrors: [], triggeredAt: 1 } }
  expect(schemas.Alert.parse({ success: true, data }).data).toEqual(data)
})
