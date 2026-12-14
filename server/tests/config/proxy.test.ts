import { describe, expect, it } from '@jest/globals'
import type { IncomingMessage } from 'node:http'
import proxyAddr from 'proxy-addr'
import { compileTrustedProxies, hasBroadProxyTrust } from '../../src/config/proxy.js'

describe('代理地址边界', () => {
  it('flags broad private proxy settings', () => {
    expect(hasBroadProxyTrust('loopback, uniquelocal')).toBe(true)
    expect(hasBroadProxyTrust('10.0.0.0/8')).toBe(true)
    expect(hasBroadProxyTrust('loopback,172.18.0.2/32')).toBe(false)
  })

  it.each(['192.0.2.1', '192.0.2.2'])('同一代理区分客户端 %s，忽略更早的地址', ip => {
    const req = {
      socket: { remoteAddress: '10.0.0.1' },
      headers: { 'x-forwarded-for': `127.0.0.1, ${ip}` }
    } as IncomingMessage
    expect(proxyAddr(req, compileTrustedProxies())).toBe('10.0.0.1')
    expect(proxyAddr(req, compileTrustedProxies('10.0.0.1'))).toBe(ip)
  })
})
