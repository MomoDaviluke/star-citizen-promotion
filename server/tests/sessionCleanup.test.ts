import { jest } from '@jest/globals'
const query = jest.fn(async (_sql: string) => ({ affectedRows: 0 }))
jest.unstable_mockModule('../src/database/pool.js', () => ({ query }))
const { startSessionCleanupJob } = await import('../src/services/sessionCleanup.js')

it('claims daily, batches deletes, tolerates failure and drains on stop', async () => {
  jest.useFakeTimers()
  try {
    const acquire = jest.fn(async () => ({ release: async () => true }) as { release(): Promise<boolean> } | null)
      .mockResolvedValueOnce(null)
    const stop = startSessionCleanupJob(acquire)
    await jest.advanceTimersByTimeAsync(1)
    expect(acquire).toHaveBeenCalledWith(expect.stringMatching(/^worker:auth-cleanup:/), 172800000)
    expect(query).not.toHaveBeenCalled()
    query.mockResolvedValueOnce({ affectedRows: 1000 })
    await jest.advanceTimersByTimeAsync(86400000)
    expect(query).toHaveBeenCalledTimes(3)
    expect(query.mock.calls[0][0]).toMatch(/user_sessions.*INTERVAL 7 DAY.*LIMIT 1000/s)
    expect(query.mock.calls[2][0]).toMatch(/password_reset_tokens.*used_at.*LIMIT 1000/s)
    query.mockRejectedValueOnce(Error('offline'))
    await jest.advanceTimersByTimeAsync(86400000)
    await stop()
    await jest.advanceTimersByTimeAsync(86400000)
    expect(query).toHaveBeenCalledTimes(4)
  } finally { jest.useRealTimers() }
})

it('waits for the current statement and skips remaining batches on stop', async () => {
  let finish!: () => void
  let started!: () => void
  const ready = new Promise<void>(resolve => { started = resolve })
  query.mockClear().mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ affectedRows: 1000 })
    started()
  }))
  const stop = startSessionCleanupJob(async () => ({ release: async () => true }))
  await ready
  const done = jest.fn()
  const stopped = stop().then(done)
  await Promise.resolve()
  expect(done).not.toHaveBeenCalled()
  finish()
  await stopped
  expect(query).toHaveBeenCalledTimes(1)
})
