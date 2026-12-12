import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import express from 'express'
import compression from 'compression'
import { createAiRouter } from '../../src/routes/ai.js'
import { LlmService } from '../../src/services/ai/llmService.js'
import { OpenAICompatibleProvider } from '../../src/services/ai/providers/openaiCompatible.js'
import { Embedder } from '../../src/services/ai/rag/embedder.js'
import { Retriever } from '../../src/services/ai/rag/retriever.js'
import { RagService } from '../../src/services/ai/ragService.js'
import { RecruiterService } from '../../src/services/ai/recruiterService.js'
import { McpAgentService } from '../../src/services/ai/mcpAgentService.js'
import { ProfileEngine } from '../../src/services/ai/profileEngine.js'
import { memorySessionRedis } from '../fixtures/aiSessionRedis.js'
import { SessionStore } from '../../src/services/ai/sessionStore.js'

const servers: Server[] = []
async function serve(server: Server) {
  servers.push(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('missing local test port')
  return 'http://127.0.0.1:' + address.port
}
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

// 真实 HTTP 和模型适配器；用回环地址与内存会话，不访问外部模型、数据库或缓存。
async function fixture(interrupted = false) {
  const closed = jest.fn()
  const upstream = await serve(createServer((req, res) => {
    req.resume()
    if (req.url === '/embeddings') {
      res.end(JSON.stringify({ data: [{ embedding: [0.1] }] }))
      return
    }
    res.setHeader('Content-Type', 'text/event-stream')
    res.write('data: {"choices":[{"delta":{"content":"部分"}}]}\n\n')
    res.on('close', closed)
    if (interrupted) res.end()
  }))
  const provider = new OpenAICompatibleProvider('chat', upstream, 'test')
  const registry = { chat: provider, embed: provider }
  const llm = new LlmService(registry, { get: async () => null, set: async () => {} })
  const ragService = new RagService(new Retriever(new Embedder(registry), async () => ({ rows: [] })), llm)
  const store = new SessionStore(memorySessionRedis())
  const recruiterService = new RecruiterService(ragService, store, new ProfileEngine())
  const agentService = new McpAgentService({ llm, mcpClient: null })
  const app = express()
  app.use(compression({ threshold: 0 }))
  app.use(express.json())
  app.use(createAiRouter({ ragService, recruiterService, agentService }))
  const url = await serve(createServer(app))
  const { sessionId } = await recruiterService.initSession()
  const start = (route: string, signal: AbortSignal) => fetch(url + route, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: '你好', sessionId }),
  })
  return { start, closed, store, sessionId }
}

describe('AI SSE 生命周期', () => {
  it.each(['/agent/chat', '/recruiter/chat'])('%s 首段可立即读取，客户端取消关闭模型流', async (route) => {
    const { start, closed, store, sessionId } = await fixture()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    try {
      const response = await start(route, controller.signal)
      const first = await response.body!.getReader().read()
      expect(new TextDecoder().decode(first.value)).toContain('部分')
      controller.abort()
      for (let i = 0; i < 100 && !closed.mock.calls.length; i++) await delay(10)
      expect(closed).toHaveBeenCalledTimes(1)
      const session = await store.getSession(sessionId)
      expect(session?.messages.some((m) => m.content === '部分')).toBe(false)
      expect(session?.turnCount).toBe(0)
      expect(session?.messages).toHaveLength(1)
    } finally {
      clearTimeout(timer)
      controller.abort()
    }
  })

  it.each(['/agent/chat', '/recruiter/chat'])('%s 模型回答中断，明确通知并且不发送 done', async (route) => {
    const { start } = await fixture(true)
    const response = await start(route, AbortSignal.timeout(3000))
    const text = await response.text()
    expect(text).toContain('部分')
    expect(text).toContain('event: error')
    expect(text).toContain('中断')
    expect(text).not.toContain('event: done')
  })
})
