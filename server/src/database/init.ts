/** Startup and admin health checks are read-only. Only the migration job owns DDL. */
import { createPool, query, testConnection, closePool } from './pool.js'
import { checkSchema } from './schema.js'

export { closePool }

export async function initDatabase(): Promise<void> {
  await createPool()
  if (!await testConnection()) throw new Error('数据库连接失败')
  await checkSchema(sql => query<Record<string, unknown>[]>(sql))
}

export default initDatabase
