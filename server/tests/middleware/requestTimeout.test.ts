import { jest } from '@jest/globals'
import { EventEmitter } from 'node:events'
import { requestTimeout } from '../../src/middleware/requestTimeout.js'

beforeEach(() => { jest.useFakeTimers() })
afterEach(() => { jest.useRealTimers() })

function run(path = '/api/v1/projects') {
  const req = { path } as { path: string; signal: AbortSignal }
  const res = Object.assign(new EventEmitter(), {
    headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn(), end: jest.fn()
  })
  requestTimeout(req as never, res as never, jest.fn())
  return { req, res }
}

test('aborts and returns 504 after 15 seconds', () => {
  const { req, res } = run()
  jest.advanceTimersByTime(15000)
  expect(req.signal.aborted).toBe(true)
  expect(res.status).toHaveBeenCalledWith(504)
  expect(res.json).toHaveBeenCalledWith({ success: false, error: '请求处理超时，请稍后重试' })
})

test.each(['agent', 'recruiter'])('SSE %s uses 180 seconds and never sends twice', name => {
  const { req, res } = run('/api/v1/ai/' + name + '/chat')
  res.headersSent = true
  jest.advanceTimersByTime(179999)
  expect(req.signal.aborted).toBe(false)
  jest.advanceTimersByTime(1)
  expect(req.signal.aborted).toBe(true)
  expect(res.json).not.toHaveBeenCalled()
  expect(res.end).toHaveBeenCalled()
})

test.each(['finish', 'close'])('%s clears timer', event => {
  const { res } = run()
  res.emit(event)
  expect(jest.getTimerCount()).toBe(0)
})
