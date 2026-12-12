/** One forward-only migration path for CI, Compose and development. */
import '../config/environment.js'
import knex from 'knex'
import { checkSchema, migrationsDirectory } from './schema.js'

async function migrate(): Promise<void> {
  const environment = process.env.NODE_ENV || 'development'
  if (environment === 'production' && (!process.env.DB_HOST || !process.env.DB_NAME || !process.env.DB_USER)) {
    throw new Error('Production migrations require explicit DB_HOST, DB_NAME and DB_USER')
  }
  // Keep the shared Knex config outside the TypeScript source/output directories.
  const configURL = new URL('../../knexfile.js', import.meta.url)
  const config = (await import(configURL.href)).default[environment]
  if (!config) throw new Error('Unknown migration environment')
  const db = knex(config)
  const read = async (sql: string) => (await db.raw(sql))[0]
  try {
    await checkSchema(read, false)
    const [, applied] = await db.migrate.latest({ directory: migrationsDirectory })
    await checkSchema(read)
    console.info(`Migration check passed (${applied.length} applied)`)
  } finally {
    await db.destroy()
  }
}

migrate().catch((error: Error) => {
  console.error('Database migration stopped:', error.message)
  process.exitCode = 1
})
