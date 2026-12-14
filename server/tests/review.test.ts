import { expect, it, jest } from '@jest/globals'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'sn-logs-'))
jest.unstable_mockModule('../src/config/index.js', () => ({
  config: { logging: { file: { enabled: true, error: join(dir, 'error.log'), combined: join(dir, 'all.log') } } }
}))

it('handles rotating file errors without recursively logging', async () => {
  const { default: logger } = await import('../src/utils/logger.js')
  const stderr = jest.spyOn(process.stderr, 'write').mockReturnValue(true)
  try {
    const files = logger.transports.slice(1)
    expect(files).toHaveLength(2)
    for (const file of files) file.emit('error', new Error('EACCES'))
    expect(stderr).toHaveBeenCalledTimes(2)
  } finally {
    stderr.mockRestore()
    logger.close()
  }
})

it('passes raw PG credentials separately', async () => {
  const env = jest.replaceProperty(process, 'env', { ...process.env,
    PG_HOST: 'postgres', PG_USER: 'app', PG_PASSWORD: 'a@:/#?b', PG_DB: 'vectors', PG_PORT: '5433' })
  try {
    const { pgPool } = await import('../src/services/ai/pgPool.js')
    expect(pgPool.options).toMatchObject({ host: 'postgres', port: 5433, user: 'app', database: 'vectors' })
    expect(pgPool.options.password).toBe('a@:/#?b')
    expect(pgPool.options.connectionString).toBeUndefined()
    await pgPool.end()
  } finally {
    env.restore()
  }
})

it('keeps PGVECTOR_URL when PG_HOST is absent', async () => {
  const url = 'postgres://localhost:5432/legacy'
  const env = jest.replaceProperty(process, 'env', { ...process.env, PG_HOST: '', PGVECTOR_URL: url })
  try {
    await jest.isolateModulesAsync(async () => {
      const { pgPool } = await import('../src/services/ai/pgPool.js')
      expect(pgPool.options.connectionString).toBe(url)
      await pgPool.end()
    })
  } finally {
    env.restore()
  }
})

it('prevents destructive rollback of session versions', async () => {
  const { down } = await import('../migrations/20261214000001_add_user_token_version.js')
  await expect(down()).rejects.toThrow(/forward-only/i)
})
