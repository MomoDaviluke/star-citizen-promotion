import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { aiConfig } from '../../../src/config/ai.js'
import { LlmService } from '../../../src/services/ai/llmService.js'
import { Embedder } from '../../../src/services/ai/rag/embedder.js'
import { Retriever } from '../../../src/services/ai/rag/retriever.js'
import { OpenAICompatibleProvider } from '../../../src/services/ai/providers/openaiCompatible.js'
import { AnthropicProvider } from '../../../src/services/ai/providers/anthropic.js'
import { ProviderError, type ChatOpts } from '../../../src/services/ai/providers/types.js'

const cache = { get: async () => null, set: async () => {} }
const chat = new OpenAICompatibleProvider('chat', 'https://chat.test', 'test')
const originalTimeout = aiConfig.requestTimeoutMs

afterEach(() => {
  jest.restoreAllMocks()
  aiConfig.requestTimeoutMs = originalTimeout
})

function setup(primary = chat) {
  const fallback = {
    name: 'fallback',
    chatStream: jest.fn(async function* () { yield '备用' }),
    chat: jest.fn(async () => ({ content: '备用' })),
    embed: jest.fn(async () => [[0.5]]),
  }
  const registry = { chat: primary, embed: primary, fallback: fallback as never }
  return { fallback, llm: new LlmService(registry, cache), embedder: new Embedder(registry) }
}

async function collect(tokens: AsyncGenerator<string>) {
  let text = ''
  for await (const token of tokens) text += token
  return text
}

describe('流式降级边界', () => {
  it.each([
    [503, '服务维护'],
    [200, 'data: {"error":{"message":"服务繁忙"}}\n\n'],
    [200, 'data: [DONE]\n\n'],
    [200, 'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n'],
  ])('首个有效 token 前失败可切换（%s，%s）', async (status, body) => {
    const { llm, fallback } = setup()
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(body, { status }))
    expect(await collect(llm.chatStream([]))).toBe('备用')
    expect(fallback.chatStream).toHaveBeenCalledTimes(1)
  })

  it('不可重试错误直接返回，不切换', async () => {
    const { llm, fallback } = setup()
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response('', { status: 401 }))
    await expect(collect(llm.chatStream([]))).rejects.toBeInstanceOf(ProviderError)
    expect(fallback.chatStream).not.toHaveBeenCalled()
  })

  it('已产生输出后异常 EOF 或 error 均中断而不是拼接两个模型', async () => {
    for (const end of ['', 'data: {"error":{"message":"故障"}}\n\ndata: [DONE]\n\n']) {
      const { llm, fallback } = setup()
      jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(
        'data: {"choices":[{"delta":{"content":"部分"}}]}\n\n' + end
      ))
      const stream = llm.chatStream([])
      expect((await stream.next()).value).toBe('部分')
      await expect(stream.next()).rejects.toThrow()
      expect(fallback.chatStream).not.toHaveBeenCalled()
    }
  })

  it('兼容 CRLF 和 data: 后无空格，提前退出释放底层流', async () => {
    const cancel = jest.fn()
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data:{"choices":[{"delta":{"content":"你好"}}]}\r\n\r\n'))
        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'))
      },
      cancel,
    })
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(body))
    const { llm } = setup()
    for await (const token of llm.chatStream([])) {
      expect(token).toBe('你好')
      break
    }
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('Anthropic 的流内错误不可被视为成功结束', async () => {
    const provider = new AnthropicProvider('claude', 'https://claude.test', 'test')
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(
      'event: error\ndata: {"type":"error","error":{"type":"overloaded_error"}}\n\n'
    ))
    await expect(collect(provider.chatStream([]))).rejects.toThrow()
  })

  it('空片段不是已输出文本，主服务首次迭代失败时允许切换', async () => {
    const primary = new OpenAICompatibleProvider('chat', 'https://chat.test', 'test')
    jest.spyOn(primary, 'chatStream').mockImplementation(async function* () {
      yield ''
      throw new ProviderError('维护中', 'chat', 503, true)
    })
    const { llm } = setup(primary)
    expect(await collect(llm.chatStream([]))).toBe('备用')
  })
})

describe('模型调用超时和客户端取消', () => {
  it('非流式、流式和嵌入都传播独立的超时信号，超时可降级', async () => {
    aiConfig.requestTimeoutMs = 35
    const timedOut: string[] = []
    jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      const signal = init?.signal
      if (!signal) throw new Error('缺少 signal')
      return new Promise<Response>((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          timedOut.push(signal.reason.name)
          reject(signal.reason)
        }, { once: true })
      })
    })
    const { llm, embedder, fallback } = setup()
    expect((await llm.chat([])).content).toBe('备用')
    expect(await collect(llm.chatStream([]))).toBe('备用')
    expect(await embedder.embed('hi')).toEqual([0.5])
    expect(timedOut).toEqual(['TimeoutError', 'TimeoutError', 'TimeoutError'])
    const fallbackOpts = fallback.chatStream.mock.calls[0][1] as ChatOpts
    expect(fallbackOpts.signal?.aborted).toBe(false)
  })

  it('用户取消时不能继续切换模型或把取消变成检索降级', async () => {
    const controller = new AbortController()
    const { llm, fallback, embedder } = setup()
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      controller.abort()
      init?.signal?.throwIfAborted()
      throw new Error('未传播取消')
    })
    const opts = { signal: controller.signal }
    await expect(collect(llm.chatStream([], opts))).rejects.toMatchObject({ name: 'AbortError' })
    await expect(llm.chat([], opts)).rejects.toMatchObject({ name: 'AbortError' })
    const retriever = new Retriever(embedder, async () => ({ rows: [] }))
    await expect(retriever.search('问题', opts)).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fallback.chat).not.toHaveBeenCalled()
    expect(fallback.chatStream).not.toHaveBeenCalled()
    expect(fallback.embed).not.toHaveBeenCalled()
  })
})
