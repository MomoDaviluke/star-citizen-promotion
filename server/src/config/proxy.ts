import proxyAddr from 'proxy-addr'

// 默认只信任直连地址。HTTP 和 WebSocket 从最近一跳起使用相同的信任边界。
export function compileTrustedProxies(value = '') {
  const sources = value.split(',').map(s => s.trim()).filter(Boolean)
  return proxyAddr.compile(sources)
}

export const trustProxy = compileTrustedProxies(process.env.TRUSTED_PROXIES)
