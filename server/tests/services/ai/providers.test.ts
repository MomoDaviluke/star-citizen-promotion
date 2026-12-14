import { jest } from '@jest/globals'
import { routeWithFallback, routeStreamWithFallback, resetProviderCircuits, getProviderCircuitStates } from '../../../src/services/ai/providers/index.js'
import { ProviderError } from '../../../src/services/ai/providers/types.js'

const registry = { a: { name: 'a' }, b: { name: 'b' } } as never
const chain = ['a', 'b']
beforeEach(() => resetProviderCircuits())

test.each([true, false])('open provider skipped across both transports, stream=%s', async stream => {
  const hit = jest.fn()
  function result(name: string) {
    if (name === 'a') {
      hit()
      throw new ProviderError('down', 'a', 503)
    }
    return name
  }
  for (let i = 0; i < 6; i++) {
    if (stream) {
      const tokens = routeStreamWithFallback(registry, chain, async function* (p) { yield result(p.name) })
      let output = ''
      for await (const token of tokens) output += token
      expect(output).toBe('b')
    } else {
      expect(await routeWithFallback(registry, chain, async p => result(p.name))).toBe('b')
    }
  }
  expect(hit).toHaveBeenCalledTimes(5)
  expect(getProviderCircuitStates()).toEqual({ a: 'OPEN', b: 'CLOSED' })
})

test.each([new DOMException('cancel', 'AbortError'), new ProviderError('bad', 'a', 400, false)])('ignores %s', async error => {
  for (let i = 0; i < 6; i++) {
    await expect(routeWithFallback(registry, ['a'], async () => { throw error })).rejects.toBe(error)
  }
  expect(getProviderCircuitStates().a).toBe('CLOSED')
})

test('protocol errors do not count as transport failures', async () => {
  for (let i = 0; i < 6; i++) {
    const error = new ProviderError('Empty model stream', 'a')
    await expect(routeWithFallback(registry, ['a'], async () => { throw error })).rejects.toBe(error)
  }
  expect(getProviderCircuitStates().a).toBe('CLOSED')
})
