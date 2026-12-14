import type { Request, Response, NextFunction } from 'express'

declare module 'express-serve-static-core' {
  interface Request {
    signal?: AbortSignal
  }
}

const streamPath = /^\/api\/v1\/ai\/(recruiter|agent)\/chat\/?$/i

export function requestTimeout(req: Request, res: Response, next: NextFunction) {
  const timeout = streamPath.test(req.path)
    ? Number(process.env.SSE_TIMEOUT_MS) || 180_000
    : Number(process.env.REQUEST_TIMEOUT_MS) || 15_000
  const controller = new AbortController()
  req.signal = controller.signal
  const timer = setTimeout(() => {
    controller.abort()
    if (res.writableEnded || res.destroyed) return
    if (res.headersSent) res.end()
    else res.status(504).json({ success: false, error: '请求处理超时，请稍后重试' })
  }, timeout)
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
