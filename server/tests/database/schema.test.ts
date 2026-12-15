import { readdir } from 'node:fs/promises'
import { checkSchema, migrationsDirectory } from '../../src/database/schema.js'

it('requires migrations through 19 and probes the session version on migrated databases', async () => {
  const files = (await readdir(migrationsDirectory)).filter(f => f.endsWith('.js')).sort()
  expect(files).toHaveLength(19)
  expect(files[14]).toBe('20261214000001_add_user_token_version.js')
  const tables = 'knex_migrations knex_migrations_lock users members projects pilots applications stats activity_logs ships events event_participants settings monitor_alerts monitor_reports application_receipts user_sessions password_reset_tokens'
  const queries: string[] = []
  await checkSchema(async sql => {
    queries.push(sql)
    if (sql.includes('information_schema')) return tables.split(' ').map(tableName => ({ tableName }))
    if (sql.includes('is_locked')) return [{ is_locked: 0 }]
    if (sql.includes('SELECT name')) return files.map(name => ({ name }))
    return []
  })
  for (const field of ['replaced_by', 'mfa_last_used_step', 'mfa_secret_enc', 'refresh_token_hash', 'token_hash']) expect(queries.join(' ')).toContain(field)
  expect(queries).toContain('SELECT token_version FROM users LIMIT 0')
})

it('rejects security tables introduced outside the migration ledger', async () => {
  const files = (await readdir(migrationsDirectory)).filter(f => f.endsWith('.js')).sort().slice(0, 15)
  const tables = 'knex_migrations knex_migrations_lock users members projects pilots applications stats activity_logs ships events event_participants settings monitor_alerts monitor_reports application_receipts user_sessions'
  await expect(checkSchema(async sql => {
    if (sql.includes('information_schema')) return tables.split(' ').map(tableName => ({ tableName }))
    if (sql.includes('SELECT name')) return files.map(name => ({ name }))
    return []
  }, false)).rejects.toThrow('Untracked')
})
