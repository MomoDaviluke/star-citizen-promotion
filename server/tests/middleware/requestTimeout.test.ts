import { jest } from '@jest/globals'
import { EventEmitter } from 'node:events'
import { requestTimeout } from '../../src/middleware/requestTimeout.js'

beforeEach(() => { jest.useFakeTimers() })
afterEach(() => { jest.useRealTimers() })

function run(path = '/api/v1/projects') {
  const req = { path } as { path: string; signal: AbortSignal }
  const res = Object.assign(new EventEmitter(), {
    locals: { timedOut: false }, headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn(), end: jest.fn()
  })
  requestTimeout(req as never, res as never, jest.fn())
  return { req, res, status: res.status, json: res.json, end: res.end }
}

test('aborts and returns 504 after 15 seconds', () => {
  const { req, status, json } = run()
  jest.advanceTimersByTime(15000)
  expect(req.signal.aborted).toBe(true)
  expect(status).toHaveBeenCalledWith(504)
  expect(json).toHaveBeenCalledWith({ success: false, error: '请求处理超时，请稍后重试' })
})

test.each(['agent', 'recruiter'])('SSE %s uses 180 seconds and never sends twice', name => {
  const { req, res, json, end } = run('/api/v1/ai/' + name + '/chat')
  res.headersSent = true
  jest.advanceTimersByTime(179999)
  expect(req.signal.aborted).toBe(false)
  jest.advanceTimersByTime(1)
  expect(req.signal.aborted).toBe(true)
  expect(json).not.toHaveBeenCalled()
  expect(end).toHaveBeenCalled()
})

test.each(['finish', 'close'])('%s clears timer', event => {
  const { res } = run()
  res.emit(event)
  expect(jest.getTimerCount()).toBe(0)
})

test.each(['-1','0','NaN','1.5','2147483648'])('invalid budgets %s fall back by route', value => {
  jest.replaceProperty(process, 'env', { ...process.env, REQUEST_TIMEOUT_MS: value, AI_REQUEST_TIMEOUT_MS: value, SSE_TIMEOUT_MS: value })
  try {
    const regular = run(), ai = run('/api/v1/ai/retrieve'), stream = run('/api/v1/ai/agent/chat')
    jest.advanceTimersByTime(15000)
    expect(regular.req.signal.aborted).toBe(true)
    expect(ai.req.signal.aborted).toBe(false)
    jest.advanceTimersByTime(30000)
    expect(ai.req.signal.aborted).toBe(true)
    expect(stream.req.signal.aborted).toBe(false)
  } finally { jest.restoreAllMocks() }
})

test('late success and catch after 504 cannot send headers again', async () => {
  const { res } = run()
  res.json.mockImplementation(() => {
    if (res.headersSent) throw Error('ERR_HTTP_HEADERS_SENT')
    res.headersSent = true
  })
  jest.advanceTimersByTime(15000)
  await Promise.resolve()
  expect(() => res.json({})).not.toThrow()
  expect(() => res.status(503).json({})).not.toThrow()
  expect(res.locals.timedOut).toBe(true)
})
