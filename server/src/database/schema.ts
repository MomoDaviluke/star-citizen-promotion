/**
 * Read-only release gate, used by the Knex runner and by the API at startup.
 * The numbered migration files, not another set of CREATE statements, own DDL.
 */
import { readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const migrationsDirectory = fileURLToPath(new URL('../../migrations/', import.meta.url))
type ReadRows = (sql: string) => Promise<Record<string, unknown>[]>
const securityMigrations = [
  '20261215000001_create_user_sessions_table.js',
  '20261215000002_create_password_reset_tokens_table.js',
  '20261215000003_add_user_mfa_and_rbac_columns.js',
  '20261215000004_add_session_rotation_and_mfa_step.js'
]
const originalTables = [
  'users', 'members', 'projects', 'pilots', 'applications', 'stats',
  'activity_logs', 'ships', 'events', 'event_participants', 'settings',
  'monitor_alerts', 'monitor_reports'
]
const tokenVersionMigration = '20261214000001_add_user_token_version.js'
const noteMigration = '20261212000001_add_application_note.js'
const receiptMigration = '20261212000002_add_application_receipts.js'

/** Never let Knex create its own ledger before identifying legacy untracked databases. */
export async function checkSchema(read: ReadRows, requireLatest = true): Promise<void> {
  const files = (await readdir(migrationsDirectory)).filter(name => name.endsWith('.js')).sort()
  if (securityMigrations.some((file, i) => files[15 + i] !== file) || files[12] !== noteMigration || files[13] !== receiptMigration || files[14] !== tokenVersionMigration) {
    throw new Error('Database migrations missing or out of order')
  }
  const tables = new Set((await read(
    'SELECT TABLE_NAME AS tableName FROM information_schema.tables WHERE table_schema = DATABASE()'
  )).map(row => row.tableName))
  if (!tables.size && !requireLatest) return
  if (!tables.has('knex_migrations') || !tables.has('knex_migrations_lock')) {
    throw new Error('Database missing Knex ledger. Do not baseline automatically; see server/RELEASE.md')
  }
  const applied = (await read('SELECT name FROM knex_migrations ORDER BY id')).map(row => row.name)
  if (applied.length < 12 || applied.some((name, index) => files[index] !== name) ||
      originalTables.some(name => !tables.has(name))) {
    throw new Error('Unexpected or incomplete migration history. Reconcile on a restored backup first')
  }
  const managed = [...originalTables, 'knex_migrations', 'knex_migrations_lock', 'application_receipts']
  for (const [i, table] of ['user_sessions', 'password_reset_tokens'].entries()) {
    if (applied.includes(securityMigrations[i])) {
      managed.push(table)
      if (!tables.has(table)) throw new Error('Missing ' + table)
      await read(i === 0
        ? 'SELECT id,user_id,token_family,refresh_token_hash,user_agent_summary,last_active_at,expires_at,revoked_at,created_at FROM user_sessions LIMIT 0'
        : 'SELECT id,user_id,token_hash,expires_at,used_at,created_at FROM password_reset_tokens LIMIT 0')
    }
  }
  if ([...tables].some(t => !managed.includes(String(t)))) throw new Error('Untracked database table')
  if (applied.includes(securityMigrations[2])) await read('SELECT role,mfa_enabled,mfa_secret_enc FROM users LIMIT 0')
  if (applied.includes(securityMigrations[3])) {
    await read('SELECT replaced_by FROM user_sessions LIMIT 0')
    await read('SELECT mfa_last_used_step FROM users LIMIT 0')
  }
  const locks = await read('SELECT is_locked FROM knex_migrations_lock')
  if (locks.length !== 1 || locks[0].is_locked !== 0) throw new Error('Database migration lock is not clear')
  if (requireLatest && applied.length !== files.length) throw new Error('Pending migrations: run npm run db:migrate')
  if (applied.includes(tokenVersionMigration)) await read('SELECT token_version FROM users LIMIT 0')
  if (applied.includes(noteMigration)) await read('SELECT note FROM applications LIMIT 0')
  if (applied.includes(receiptMigration)) {
    await read('SELECT digest, application_id FROM application_receipts LIMIT 0')
  } else if (tables.has('application_receipts')) {
    throw new Error('Untracked receipt table. Reconcile on a restored backup first')
  }
}
