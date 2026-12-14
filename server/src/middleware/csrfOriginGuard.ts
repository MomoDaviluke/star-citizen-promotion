import type { RequestHandler } from 'express'
import { config } from '../config/index.js'

export function trustedOrigins() {
  return config.nodeEnv === 'production' ? config.cors.allowedOrigins : [
    ...config.cors.allowedOrigins, config.frontendUrl, 'http://localhost:3000', 'http://127.0.0.1:3000',
    'http://localhost:5173', 'http://127.0.0.1:5173'
  ]
}

export function csrfOriginGuard(strict = process.env.NODE_ENV !== 'test' || process.env.CSRF_STRICT_ORIGIN === 'true'): RequestHandler {
  return (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ||
        (req.cookies?.auth_token === undefined && req.cookies?.refresh_token === undefined)) return next()
    let origin = req.get('Origin')
    const referer = req.get('Referer')
    if (origin === undefined && referer !== undefined) {
      try { origin = new URL(referer).origin } catch { origin = '' }
    }
    if (origin === undefined ? !strict : !!origin && origin !== 'null' && trustedOrigins().includes(origin)) return next()
    res.status(403).json({ success: false, code: origin === undefined ? 'CSRF_ORIGIN_REQUIRED' : 'CSRF_ORIGIN_DENIED', error: '请求来源验证失败' })
  }
}
