import { afterEach, beforeEach, expect, it, jest } from '@jest/globals'

const original = process.env
const url = 'postgres://localhost/vector'
beforeEach(() => {
  jest.resetModules()
  process.env = { ...original, PGVECTOR_URL: url, PG_HOST: 'postgres', PG_PASSWORD: 'test' }
})
afterEach(() => {
  process.env = original
  jest.restoreAllMocks()
})

it('残留 PG_HOST 不覆盖连接串', async () => {
  delete process.env.PG_PASSWORD
  const { pgPool } = await import('../src/services/ai/pgPool.js')
  expect(pgPool.options.connectionString).toBe(url)
  await pgPool.end()
})

it('仅设置分离参数时只提示一次，不输出凭据', async () => {
  delete process.env.PGVECTOR_URL
  const warn = jest.spyOn(process.stderr, 'write').mockReturnValue(true)
  const { pgPool } = await import('../src/services/ai/pgPool.js')
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('PG_HOST'))
  expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('test'))
  await pgPool.end()
})

it.each(['1e2', '0x50', '0', '-1', '5432.5', '65536', 'abc', '1', '65535'])('分离参数校验端口 %s', async port => {
  process.env.PG_PORT = port
  const warn = jest.spyOn(process.stderr, 'write').mockReturnValue(true)
  const { pgPool } = await import('../src/services/ai/pgPool.js')
  expect(pgPool.options.host).toBe('postgres')
  expect(pgPool.options.port).toBe(['1', '65535'].includes(port) ? Number(port) : 5432)
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('PGVECTOR_URL'))
  await pgPool.end()
})
