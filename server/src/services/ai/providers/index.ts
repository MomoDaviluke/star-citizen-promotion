/**
 * @file Provider 工厂与路由
 * @description 根据 aiConfig 创建 provider 实例,提供降级链路由
 * @module server/services/ai/providers/index
 */

import { setTimeout as delay } from 'node:timers/promises'
import { CircuitBreaker, CircuitOpenError } from '../../../utils/circuitBreaker.js'
import logger from '../../../utils/logger.js'
import { aiConfig } from '../../../config/ai.js'
import { OpenAICompatibleProvider } from './openaiCompatible.js'
import { AnthropicProvider } from './anthropic.js'
import type { LLMProvider } from './types.js'
import { ProviderError } from './types.js'

export type ProviderRegistry = Record<string, LLMProvider>

const circuits = new Map<string, CircuitBreaker>()
export function resetProviderCircuits() { circuits.clear() }
export function getProviderCircuitStates() {
  return Object.fromEntries(Array.from(circuits, ([name, circuit]) => [name, circuit.getState()]))
}

function providerFailure(error: unknown) {
  if (error instanceof ProviderError) {
    return error.retryable && ((error.statusCode ?? 0) >= 500 || error.statusCode === 408)
  }
  if (!(error instanceof Error || error instanceof DOMException) || error.name === 'AbortError') return false
  return error.name === 'TimeoutError' || (error.name === 'TypeError' && /fetch failed|network/i.test(error.message)) ||
    /^(ECONN|ENET|EHOST|EAI_|ENOTFOUND|ETIMEDOUT|UND_ERR)/.test((error as NodeJS.ErrnoException).code ?? '')
}

function circuitFor(name: string) {
  let circuit = circuits.get(name)
  if (!circuit) {
    circuit = new CircuitBreaker({
      name, isFailure: providerFailure,
      onStateChange: (from, to) => logger.warn('AI Provider 熔断状态变更', { name, from, to })
    })
    circuits.set(name, circuit)
  }
  return circuit
}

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
async function* attempts(registry: ProviderRegistry, chain: string[], parent?: AbortSignal) {
  let retries = 0
  for (const name of chain) {
    parent?.throwIfAborted()
    const provider = registry[name]
    if (!provider) continue
    const circuit = circuitFor(name)
    if (circuit.getState() === 'OPEN') {
      logger.warn('跳过已熔断的 AI Provider，尝试备用槽位', { name })
      continue
    }
    if (retries > 0) {
      const ceiling = Math.min(500, 50 * 2 ** (retries - 1))
      await delay(Math.random() * ceiling, undefined, { signal: parent })
    }
    retries++
    const controller = new AbortController()
    const cancel = () => controller.abort(parent?.reason)
    parent?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(() => {
      controller.abort(new DOMException('Model request timed out', 'TimeoutError'))
    }, aiConfig.requestTimeoutMs)
    try {
      yield { provider, signal: controller.signal, circuit }
    } finally {
      clearTimeout(timer)
      parent?.removeEventListener('abort', cancel)
    }
  }
}

function retryableError(err: unknown, parent?: AbortSignal): Error {
  parent?.throwIfAborted()
  if (err instanceof CircuitOpenError) logger.warn('AI Provider 探测繁忙，尝试备用槽位')
  if ((err instanceof ProviderError && !err.retryable) || (err as Error)?.name === 'AbortError') throw err
  return err instanceof Error ? err : new Error(String(err))
}

export async function routeWithFallback<T>(
  registry: ProviderRegistry,
  chain: string[],
  fn: (provider: LLMProvider, signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal
): Promise<T> {
  let lastError: Error | undefined
  for await (const { provider, signal, circuit } of attempts(registry, chain, parent)) {
    try {
      return await circuit.execute(async () => {
        try {
          const result = await fn(provider, signal)
          signal.throwIfAborted()
          return result
        } catch (error) {
          signal.throwIfAborted()
          throw error
        }
      })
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
  for await (const { provider, signal, circuit } of attempts(registry, chain, parent)) {
    let emitted = false
    try {
      yield* circuit.executeStream(async function* () {
        try {
          for await (const token of fn(provider, signal)) {
            signal.throwIfAborted()
            if (!token) continue
            emitted = true
            yield token
          }
          signal.throwIfAborted()
          if (!emitted) throw new ProviderError('Empty model stream', provider.name)
        } catch (error) {
          signal.throwIfAborted()
          throw error
        }
      })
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
