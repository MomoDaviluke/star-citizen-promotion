import { getTraceContext } from '../observability/tracing.js'
/**
 * @file 请求 ID 中间件
 * @description 为每个请求生成唯一 ID，支持全链路追踪
 * @module server/middleware/requestId
 */

import { randomUUID } from 'node:crypto'
import { Request, Response, NextFunction } from 'express'
import logger from '../utils/logger.js'

function getRequestId(req: Request): string {
  const supplied = req.headers['x-request-id']
  return typeof supplied === 'string' && /^[\w-]{1,48}$/.test(supplied) ? supplied : randomUUID()
}

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = getRequestId(req)
  ;(req as Request & { id: string }).id = id
  res.setHeader('X-Request-ID', id)

  const { traceId } = getTraceContext()
  if (traceId) res.setHeader('X-Trace-Id', traceId)

  logger.info('请求开始', {
    requestId: id,
    method: req.method
  })

  next()
}

export default requestId
