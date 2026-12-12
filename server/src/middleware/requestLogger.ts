import { Request, Response, NextFunction } from 'express'
import logger from '../utils/logger.js'

/** Express route definitions are server-owned; originalUrl, path and headers are not. */
export function routeLabel(req: Request): string {
  return typeof req.route?.path === 'string' ? req.route.path : 'unmatched'
}

/** Never log request bodies, referers, URL parameters or arbitrary headers, even in dev. */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now()
  res.once('finish', () => {
    const data = {
      method: req.method,
      route: routeLabel(req),
      statusCode: res.statusCode,
      responseTime: Date.now() - startTime,
      requestId: (req as Request & { id?: string }).id
    }
    if (res.statusCode >= 400) logger.error('请求失败', data)
    else logger.info('请求', data)
  })
  next()
}

export default requestLogger
