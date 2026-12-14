import proxyAddr from 'proxy-addr'

// 默认只信任直连地址。HTTP 和 WebSocket 从最近一跳起使用相同的信任边界。
export function compileTrustedProxies(value = '') {
  const sources = value.split(',').map(s => s.trim()).filter(Boolean)
  return proxyAddr.compile(sources)
}

export function hasBroadProxyTrust(value = '') {
  const broad = ['uniquelocal', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', 'fc00::/7', '0.0.0.0/0', '::/0']
  return value.split(',').some(source => broad.includes(source.trim().toLowerCase()))
}

export const trustProxy = compileTrustedProxies(process.env.TRUSTED_PROXIES)
