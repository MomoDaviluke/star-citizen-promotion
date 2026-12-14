import { EventEmitter } from 'node:events'
import { RedisWsEventBus } from '../../src/services/wsEventBus.js'

export function fakeBuses() {
  const channel = new EventEmitter()
  return [1, 2].map(() => new RedisWsEventBus({
    publish: async (name: string, body: string) => channel.emit('message', name, body),
    disconnect() {},
  }, Object.assign(channel, { subscribe: async () => {}, disconnect() {} })))
}
