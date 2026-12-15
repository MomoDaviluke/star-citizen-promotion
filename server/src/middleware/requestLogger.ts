import { Request, Response, NextFunction } from 'express'
import logger from '../utils/logger.js'
import { routeLabel } from './routeLabel.js'

export { routeLabel }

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
