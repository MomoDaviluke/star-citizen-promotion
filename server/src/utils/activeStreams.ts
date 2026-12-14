import type { Response } from 'express'

const streams = new Map<Response, AbortController>()

export function trackStream(res: Response, request: AbortSignal) {
  const controller = new AbortController()
  streams.set(res, controller)
  const remove = () => streams.delete(res)
  res.once('finish', remove)
  res.once('close', remove)
  return AbortSignal.any([request, controller.signal])
}

export function closeActiveStreams() {
  for (const [res, controller] of streams) {
    controller.abort()
    if (!res.destroyed && !res.writableEnded) res.end()
  }
}
