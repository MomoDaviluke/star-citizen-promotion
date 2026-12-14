/**
 * @file 速率限制中间件集合
 * @description 集中定义所有 rate limiters，便于路由文件显式引用
 *   - apiLimiter: 全局 API 限流（在 index.ts 中通过 app.use('/api/', apiLimiter) 应用）
 * @module server/middleware/rateLimiters
 *
 * @note 路由在本文件之外直接调用 rateLimit(buildLimiterOptions(...))。
 */

import { isIPv6 } from 'node:net'
import { sharedRedisEnabled } from '../services/ai/redisClient.js'
import { RedisRateLimitStore } from './redisRateLimitStore.js'
import type { Options } from 'express-rate-limit'
import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit'
import { config } from '../config/index.js'

export function normalizeClientIp(ip: string) {
  const address = ip.split('%')[0]
  if (!isIPv6(address)) return ip
  const [left, right] = new URL('http://[' + address + ']').hostname.slice(1, -1).split('::')
  const head = left ? left.split(':') : []
  const tail = right ? right.split(':') : []
  const words = [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail]
  if (words.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    return words.slice(6).flatMap(word => [parseInt(word, 16) >> 8, parseInt(word, 16) & 255]).join('.')
  }
  return words.slice(0, 4).join(':') + '::/64'
}

type LimiterOptions = Partial<Options> & { prefix: string }

export function buildLimiterOptions({ prefix, message, ...options }: LimiterOptions): Partial<Options> {
  return {
    standardHeaders: true, legacyHeaders: false,
    ...options,
    ...(sharedRedisEnabled() && !options.store && { store: new RedisRateLimitStore(prefix) }),
    keyGenerator: req => normalizeClientIp(req.ip || 'unknown'),
    message: { success: false, error: message?.error ?? '请求过于频繁，请稍后再试' },
  }
}

export const limiterOptions = buildLimiterOptions

export function createRateLimiter(options: LimiterOptions) {
  return rateLimit(buildLimiterOptions(options))
}

/**
 * 全局 API 速率限制
 * @description 应用于所有 /api/ 路径，防止 API 滥用
 */
export const apiLimiter: RateLimitRequestHandler = createRateLimiter({
  prefix: 'api',
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: { error: '请求过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
})
