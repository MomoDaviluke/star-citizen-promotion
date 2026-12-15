import { breakerState } from '../observability/metrics.js'
export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN'

interface Options {
  name: string
  failureThreshold?: number
  cooldownMs?: number
  halfOpenMaxAttempts?: number
  isFailure?: (error: unknown) => boolean
  onStateChange?: (from: CircuitState, to: CircuitState) => void
}

export class CircuitOpenError extends Error {
  constructor(name: string) {
    super('Circuit open: ' + name)
    this.name = 'CircuitOpenError'
  }
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED'
  private failures = 0
  private retryAt = 0
  private probes = 0
  private generation = 0

  constructor(private readonly options: Options) {
    breakerState.set({ name: options.name }, 0)
  }

  getState() {
    if (this.state === 'OPEN' && Date.now() >= this.retryAt) this.transition('HALF_OPEN')
    return this.state
  }

  getStats() {
    return { state: this.getState(), failures: this.failures, probes: this.probes, retryAt: this.retryAt }
  }

  reset() {
    this.transition('CLOSED')
  }

  private transition(next: CircuitState) {
    const previous = this.state
    this.state = next
    breakerState.set({ name: this.options.name }, { CLOSED: 0, HALF_OPEN: 1, OPEN: 2 }[next])
    this.generation++
    this.probes = 0
    this.retryAt = next === 'OPEN' ? Date.now() + (this.options.cooldownMs ?? 30_000) : 0
    if (next === 'CLOSED') this.failures = 0
    if (previous !== next) this.options.onStateChange?.(previous, next)
  }

  private enter() {
    const state = this.getState()
    if (state === 'OPEN' || (state === 'HALF_OPEN' && this.probes >= (this.options.halfOpenMaxAttempts ?? 1))) {
      throw new CircuitOpenError(this.options.name)
    }
    if (state === 'HALF_OPEN') this.probes++
    const generation = this.generation
    return (outcome: 'success' | 'failure' | 'cancel', error?: unknown) => {
      // 旧请求不能覆盖新一轮探测结果。
      if (generation !== this.generation) return
      if (state === 'HALF_OPEN') this.probes--
      if (outcome === 'success') {
        this.failures = 0
        if (state === 'HALF_OPEN') this.reset()
      } else if (outcome === 'failure' && (this.options.isFailure?.(error) ?? true)) {
        this.failures++
        if (state === 'HALF_OPEN' || this.failures >= (this.options.failureThreshold ?? 5)) this.transition('OPEN')
      }
    }
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const finish = this.enter()
    try {
      const result = await fn()
      finish('success')
      return result
    } catch (error) {
      finish('failure', error)
      throw error
    }
  }

  async *executeStream<T>(fn: () => AsyncGenerator<T, void>) {
    const finish = this.enter()
    let outcome: 'success' | 'cancel' | 'failure' = 'cancel'
    try {
      yield* fn()
      outcome = 'success'
    } catch (error) {
      outcome = 'failure'
      finish('failure', error)
      throw error
    } finally {
      // 消费者提前 return 时释放半开探测名额。
      if (outcome !== 'failure') finish(outcome)
    }
  }
}
