/**
 * Read-only release gate, used by the Knex runner and by the API at startup.
 * The numbered migration files, not another set of CREATE statements, own DDL.
 */
import { readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const migrationsDirectory = fileURLToPath(new URL('../../migrations/', import.meta.url))
type ReadRows = (sql: string) => Promise<Record<string, unknown>[]>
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
  if (files[12] !== noteMigration || files[13] !== receiptMigration || files[14] !== tokenVersionMigration) {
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
