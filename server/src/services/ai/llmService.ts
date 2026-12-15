import { llmRequests, firstToken } from '../../observability/metrics.js'
import { withSpan } from '../../observability/tracing.js'
import { budget } from './tokenBudget.js'
/**
 * @file LLM Service
 * @description 统一 LLM 调用入口:缓存 + 降级链 + 限流
 * @module server/services/ai/llmService
 */

import { createHash } from 'node:crypto'
import { aiConfig } from '../../config/ai.js'
import { routeWithFallback, routeStreamWithFallback, type ProviderRegistry } from './providers/index.js'
import type { ChatMessage, ChatOpts, ChatResponse } from './providers/types.js'

export interface CacheAdapter {
  get<T>(key: string): Promise<T | null>
  set(key: string, value: unknown, ttl?: number): Promise<void>
}

async function observedChat(provider: string, call: () => Promise<ChatResponse>) {
  try {
    const result = await withSpan('llm.chat', { provider }, call)
    llmRequests.inc({ provider, status: 'success' })
    return result
  } catch (error) {
    llmRequests.inc({ provider, status: 'error' })
    throw error
  }
}

async function* observedStream(provider: string, stream: AsyncGenerator<string, void, unknown>) {
  const start = performance.now()
  let emitted = false
  let status = 'cancelled'
  try {
    while (true) {
      const next = emitted ? await stream.next() : await withSpan('llm.first_token', { provider }, async () => {
        let item = await stream.next()
        while (!item.done && !item.value) item = await stream.next()
        return item
      })
      if (next.done) {
        status = emitted ? 'success' : 'error'
        return
      }
      if (!emitted) firstToken.observe({ provider }, (performance.now() - start) / 1000)
      emitted = true
      yield next.value
    }
  } catch (error) {
    status = 'error'
    throw error
  } finally {
    llmRequests.inc({ provider, status })
    await stream.return()
  }
}

export class LlmService {
  constructor(
    private registry: ProviderRegistry,
    private cache: CacheAdapter
  ) {}

  async chat(messages: ChatMessage[], opts: ChatOpts = {}): Promise<ChatResponse> {
    opts.signal?.throwIfAborted()
    const cacheKey = this.cacheKey(messages, opts)
    // 尝试缓存
    const cached = await this.cache.get<ChatResponse>(cacheKey).catch(() => null)
    opts.signal?.throwIfAborted()
    if (cached) return cached

    const date = await budget.acquire()
    // 调用 provider(带降级)
    const chain = [aiConfig.routing.chat.primary, ...aiConfig.routing.chat.fallback]
    const result = await routeWithFallback(this.registry, chain, (provider, signal) =>
      observedChat(provider.name, () => provider.chat(messages, { ...opts, signal, model: this.modelFor(provider.name, opts.model || aiConfig.models.chat) })),
      opts.signal
    )

    await budget.charge(result.usage?.totalTokens || (JSON.stringify(messages).length + result.content.length) / 3, date)
    // 写入缓存(失败不影响主流程)
    await this.cache.set(cacheKey, result, aiConfig.cacheTtl).catch(() => {})

    return result
  }

  async *chatStream(messages: ChatMessage[], opts: ChatOpts = {}): AsyncGenerator<string, void, unknown> {
    // 流式不缓存(无法缓存 stream)
    const chain = [aiConfig.routing.chatStream.primary, ...aiConfig.routing.chatStream.fallback]
    opts.signal?.throwIfAborted()
    const date = await budget.acquire()
    let chars = JSON.stringify(messages).length
    const stream = routeStreamWithFallback(this.registry, chain, (provider, signal) =>
      observedStream(provider.name, provider.chatStream(messages, {
        ...opts,
        signal,
        model: this.modelFor(provider.name, opts.model || aiConfig.models.chatStream),
      })),
      opts.signal
    )
    try {
      for await (const chunk of stream) {
        chars += chunk.length
        yield chunk
      }
    } finally {
      await budget.charge(chars / 3, date)
    }
  }

  private modelFor(name: string, primary: string): string | undefined {
    // Anthropic 不接受主服务的 OpenAI 兼容模型名，缺省由原生 provider 决定。
    if (name === 'claude') return aiConfig.providers.claude.model
    return aiConfig.providers[name]?.model || primary
  }

  private cacheKey(messages: ChatMessage[], opts: ChatOpts): string {
    const model = opts.model || aiConfig.models.chat
    const content = messages.map((m) => `${m.role}:${m.content}`).join('|')
    // temperature/maxTokens/routingHint 会影响 LLM 输出,必须参与 cacheKey
    // signal 不参与(不影响结果且不可序列化)
    const extra = `${opts.temperature ?? ''}:${opts.maxTokens ?? ''}:${opts.routingHint ?? ''}`
    const hash = createHash('sha256').update(`${model}:${content}:${extra}`).digest('hex').slice(0, 32)
    return `llm:chat:${model}:${hash}`
  }
}
