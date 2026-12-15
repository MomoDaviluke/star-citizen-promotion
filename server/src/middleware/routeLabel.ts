import type { Request } from 'express'

/** Only static router mounts and Express route patterns belong in telemetry. */
export function routeLabel(req: Request): string {
  const pattern = req.route?.path
  if (typeof pattern !== 'string') return 'unmatched'
  const prefix = req.baseUrl || ''
  return pattern === '/' ? prefix || '/' : prefix + pattern
}
