import { readdir } from 'node:fs/promises'
import { checkSchema, migrationsDirectory } from '../../src/database/schema.js'

it('requires migration 15 and probes the session version on migrated databases', async () => {
  const files = (await readdir(migrationsDirectory)).filter(f => f.endsWith('.js')).sort()
  expect(files[14]).toBe('20261214000001_add_user_token_version.js')
  const tables = 'knex_migrations knex_migrations_lock users members projects pilots applications stats activity_logs ships events event_participants settings monitor_alerts monitor_reports application_receipts'
  const queries: string[] = []
  await checkSchema(async sql => {
    queries.push(sql)
    if (sql.includes('information_schema')) return tables.split(' ').map(tableName => ({ tableName }))
    if (sql.includes('is_locked')) return [{ is_locked: 0 }]
    if (sql.includes('SELECT name')) return files.map(name => ({ name }))
    return []
  })
  expect(queries).toContain('SELECT token_version FROM users LIMIT 0')
})
