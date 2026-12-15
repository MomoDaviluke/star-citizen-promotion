import type { RequestHandler } from 'express'
import type { ZodType } from 'zod'
import { ApiError } from '../middleware/errorHandler.js'

export function validateSchema(schema: ZodType, message = '输入验证失败'): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      return next(ApiError.badRequest(message, result.error.issues.map(issue => ({
        type: 'field', location: 'body', path: issue.path.join('.'), msg: message
      }))))
    }
    req.body = result.data
    next()
  }
}
