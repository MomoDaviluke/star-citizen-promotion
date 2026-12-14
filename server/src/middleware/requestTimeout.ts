import type { Request, Response, NextFunction } from 'express'

import { aiConfig } from '../config/ai.js'

declare module 'express-serve-static-core' {
  interface Request {
    signal?: AbortSignal
  }
}

const streamPath = /^\/api\/v1\/ai\/(recruiter|agent)\/chat\/?$/i

function budget(value: string | undefined, fallback: number) {
  const ms = Number(value)
  return Number.isSafeInteger(ms) && ms > 0 && ms <= 2_147_483_647 ? ms : fallback
}

function timeoutFor(path: string) {
  if (streamPath.test(path)) return budget(process.env.SSE_TIMEOUT_MS, 180_000)
  if (/^\/api\/v1\/ai\//i.test(path)) {
    const llm = aiConfig.requestTimeoutMs
    const fallback = Math.min(2_147_483_647, Math.max(45_000, llm + 10_000))
    return Math.max(llm, budget(process.env.AI_REQUEST_TIMEOUT_MS, fallback))
  }
  return budget(process.env.REQUEST_TIMEOUT_MS, 15_000)
}

export function requestTimeout(req: Request, res: Response, next: NextFunction) {
  const controller = new AbortController()
  req.signal = controller.signal
  const timer = setTimeout(() => {
    res.locals.timedOut = true
    if (res.writableEnded || res.destroyed) return controller.abort()
    if (res.headersSent) res.end()
    else res.status(504).json({ success: false, error: '请求处理超时，请稍后重试' })
    // 先完成 504，再阻止异步回调（含同步 abort 监听器）重复发送。
    const ignore = () => res
    res.status = ignore
    res.json = ignore
    res.send = ignore
    res.end = ignore
    controller.abort()
  }, timeoutFor(req.path))
  timer.unref()
  function cleanup() {
    clearTimeout(timer)
    res.off('finish', cleanup)
    res.off('close', cleanup)
    if (!res.writableEnded) controller.abort()
  }
  res.once('finish', cleanup)
  res.once('close', cleanup)
  next()
}
