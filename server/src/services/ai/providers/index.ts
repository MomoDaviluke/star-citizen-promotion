/**
 * @file Provider 工厂与路由
 * @description 根据 aiConfig 创建 provider 实例,提供降级链路由
 * @module server/services/ai/providers/index
 */

import { aiConfig } from '../../../config/ai.js'
import { OpenAICompatibleProvider } from './openaiCompatible.js'
import { AnthropicProvider } from './anthropic.js'
import type { LLMProvider } from './types.js'
import { ProviderError } from './types.js'

export type ProviderRegistry = Record<string, LLMProvider>

/**
 * 创建所有已配置 provider 的实例
 */
export function createProviders(): { providers: ProviderRegistry; registry: ProviderRegistry } {
  const registry: ProviderRegistry = {}
  for (const [name, cfg] of Object.entries(aiConfig.providers)) {
    if (!cfg.enabled) continue
    if (cfg.type === 'openai-compatible') {
      registry[name] = new OpenAICompatibleProvider(name, cfg.baseURL, cfg.apiKey)
    } else if (cfg.type === 'anthropic') {
      registry[name] = new AnthropicProvider(name, cfg.baseURL, cfg.apiKey)
    }
  }
  return { providers: registry, registry }
}

/**
 * 每次调用单独计时，直到响应体读取结束；取消来自客户端时整条链都停止。
 * 生成器的 finally 同时覆盖正常结束、出错、下游提前停止读取。
 */
function* attempts(registry: ProviderRegistry, chain: string[], parent?: AbortSignal) {
  for (const name of chain) {
    parent?.throwIfAborted()
    const provider = registry[name]
    if (!provider) continue
    const controller = new AbortController()
    const cancel = () => controller.abort(parent?.reason)
    parent?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(() => {
      controller.abort(new DOMException('Model request timed out', 'TimeoutError'))
    }, aiConfig.requestTimeoutMs)
    try {
      yield { provider, signal: controller.signal }
    } finally {
      clearTimeout(timer)
      parent?.removeEventListener('abort', cancel)
    }
  }
}

function retryableError(err: unknown, parent?: AbortSignal): Error {
  parent?.throwIfAborted()
  if (err instanceof ProviderError && !err.retryable) throw err
  return err instanceof Error ? err : new Error(String(err))
}

export async function routeWithFallback<T>(
  registry: ProviderRegistry,
  chain: string[],
  fn: (provider: LLMProvider, signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal
): Promise<T> {
  let lastError: Error | undefined
  for (const { provider, signal } of attempts(registry, chain, parent)) {
    try {
      const result = await fn(provider, signal)
      signal.throwIfAborted()
      return result
    } catch (err) {
      lastError = retryableError(err, parent)
    }
  }
  throw lastError || new Error('No provider available in chain')
}

/** 必须实际迭代流才能知道主服务是否可用；首段文本交给下游后绝不切换。 */
export async function* routeStreamWithFallback(
  registry: ProviderRegistry,
  chain: string[],
  fn: (provider: LLMProvider, signal: AbortSignal) => AsyncGenerator<string, void, unknown>,
  parent?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  let lastError: Error | undefined
  for (const { provider, signal } of attempts(registry, chain, parent)) {
    let emitted = false
    try {
      for await (const token of fn(provider, signal)) {
        signal.throwIfAborted()
        if (!token) continue
        emitted = true
        yield token
      }
      signal.throwIfAborted()
      if (!emitted) throw new ProviderError('Empty model stream', provider.name)
      return
    } catch (err) {
      if (emitted) throw err
      lastError = retryableError(err, parent)
    }
  }
  throw lastError || new Error('No provider available in chain')
}

// 单例 registry(懒加载)
let _registry: ProviderRegistry | null = null
export function getRegistry(): ProviderRegistry {
  if (!_registry) {
    _registry = createProviders().registry
  }
  return _registry
}
