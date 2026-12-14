/**
 * @file 速率限制中间件集合
 * @description 集中定义所有 rate limiters，便于路由文件显式引用
 *   - apiLimiter: 全局 API 限流（在 index.ts 中通过 app.use('/api/', apiLimiter) 应用）
 *   - authLimiter: 认证端点严格限流
 *   - refreshLimiter: 令牌刷新端点限流
 *   - adminLimiter: 管理员路由专用限流（更严格，供管理员路由显式应用）
 * @module server/middleware/rateLimiters
 *
 * @note CodeQL 检测单文件时无法识别跨文件的全局中间件应用，因此管理员路由
 *   应显式应用 adminLimiter 以满足静态分析要求。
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

/**
 * 认证端点严格速率限制
 * @description 登录/注册端点，15 分钟内最多 10 次
 */
export const authLimiter: RateLimitRequestHandler = createRateLimiter({
  prefix: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: '登录尝试过于频繁，请 15 分钟后再试' },
  standardHeaders: true,
  legacyHeaders: false
})

/**
 * 令牌刷新端点速率限制
 * @description 防止对刷新端点的滥用和暴力探测
 */
export const refreshLimiter: RateLimitRequestHandler = createRateLimiter({
  prefix: 'refresh',
  windowMs: 60 * 60 * 1000, // 1 小时
  max: 60,
  message: { error: '令牌刷新过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
})

/**
 * 管理员路由专用速率限制
 * @description 比全局 API 更严格，1 分钟内最多 30 次请求
 *   供管理员专用路由（如 activity-logs）显式应用，既满足 CodeQL 静态分析
 *   又提供更细粒度的安全控制
 */
export const adminLimiter: RateLimitRequestHandler = createRateLimiter({
  prefix: 'admin',
  windowMs: 60 * 1000, // 1 分钟
  max: 30,
  message: { error: '管理员操作过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
})
