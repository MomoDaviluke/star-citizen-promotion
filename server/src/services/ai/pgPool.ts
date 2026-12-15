import { withSpan } from '../../observability/tracing.js'
/**
 * @file PostgreSQL 连接池
 * @description 独立于 MySQL pool,专用于 pgvector 向量库
 * @module server/services/ai/pgPool
 */

import pg from 'pg'
import { aiConfig } from '../../config/ai.js'

const { Pool } = pg
const useParams = Boolean(process.env.PG_HOST && process.env.PG_PASSWORD)
const port = /^\d+$/.test(process.env.PG_PORT || '') ? Number(process.env.PG_PORT) : 0
if (useParams) {
  process.stderr.write('[pgPool] Warning: PG_HOST and PG_PASSWORD take precedence over PGVECTOR_URL\n')
}

export const pgPool = new Pool({
  ...(useParams ? {
    host: process.env.PG_HOST,
    port: port >= 1 && port <= 65535 ? port : 5432,
    user: process.env.PG_USER,
    password: process.env.PG_PASSWORD,
    database: process.env.PG_DB,
  } : { connectionString: aiConfig.pgvectorUrl }),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
})

pgPool.on('error', () => {
  process.stderr.write('[pgPool] Unexpected error on idle client\n')
})

/**
 * 执行查询(参数化)
 */
export async function pgQuery<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<pg.QueryResult<T>> {
  return withSpan('postgresql.query', { 'db.system.name': 'postgresql' }, () => pgPool.query<T>(text, params))
}

export async function closePgPool(): Promise<void> {
  await pgPool.end()
}
