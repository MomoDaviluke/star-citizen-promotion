import { slowQueries } from '../observability/metrics.js'
import { withSpan } from '../observability/tracing.js'
/**
 * @file MySQL 数据库连接池
 * @description 管理 MySQL 连接池，提供统一的数据库访问接口
 * @module server/database/pool
 */

import mysql, { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise'
import { config } from '../config/index.js'
import logger from '../utils/logger.js'

let pool: Pool | null = null
let readPool: Pool | null = null

function sanitizeSql(sql: string) {
  return sql.replace(/'(?:\\.|''|[^'\\])*'|"(?:\\.|""|[^"\\])*"|\/\*[\s\S]*?\*\/|(?:--|#)[^\n]*|\b\d+(?:\.\d+)?\b/g, '?')
    .replace(/\s+/g, ' ').slice(0, 200)
}

export async function createPool(): Promise<Pool> {
  if (pool) {
    return pool
  }

  pool = openPool()
  if (config.database.read) readPool = openPool(config.database.read)
  return pool
}

export function getReadPool(): Pool {
  return readPool ?? getPool()
}

function openPool(overrides?: typeof config.database.read): Pool {
  const dbConfig = {
    serverPublicKey: config.database.serverPublicKey,
    host: config.database.host,
    port: config.database.port,
    user: config.database.user,
    password: config.database.password,
    database: config.database.name,
    waitForConnections: config.database.waitForConnections,
    connectionLimit: config.database.connectionLimit,
    // 从统一配置读取 queueLimit，保持单一配置源
    queueLimit: config.database.queueLimit,
    connectTimeout: config.database.connectTimeout,
    idleTimeout: 60000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    timezone: config.database.timezone,
    charset: config.database.charset,
    ...overrides
  }

  const connectionPool = mysql.createPool(dbConfig)
  // mysql2 的 timezone 只控制编解码。首条业务 SQL 前让会话使用同一偏移。
  connectionPool.pool.on('connection', connection => {
    connection.query('SET SESSION time_zone = ?', [dbConfig.timezone], (err: Error | null) => {
      if (err) {
        logger.error('数据库会话时区初始化失败', { error: err.message })
        connection.destroy()
      }
    })
  })
  return connectionPool
}

/**
 * 获取数据库连接池
 * @returns MySQL 连接池实例
 */
export function getPool(): Pool {
  if (!pool) {
    throw new Error('数据库连接池未初始化，请先调用 createPool()')
  }
  return pool
}

/**
 * 规范化 SQL 参数：把 ISO 8601 时间字符串转为 Date 对象
 * @description MySQL datetime 列在严格模式（STRICT_TRANS_TABLES）下不接受
 *              'YYYY-MM-DDTHH:mm:ssZ' 格式字符串。mysql2 的 escape 会把 Date 对象
 *              正确序列化为 'YYYY-MM-DD HH:mm:ss'。在 query 入口统一转换，
 *              所有 service 无需逐个处理时间格式。
 */
const ISO_8601_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/
function normalizeParams(params: unknown[]): unknown[] {
  return params.map((p) => {
    if (typeof p === 'string' && ISO_8601_PATTERN.test(p)) {
      return new Date(p)
    }
    return p
  })
}

/**
 * 执行 SQL 查询
 * @param sql - SQL 语句
 * @param params - 参数数组
 * @returns 查询结果
 */
export async function query<T = RowDataPacket[]>(sql: string, params: unknown[] = []): Promise<T> {
  return runQuery<T>(getPool(), sql, params)
}

export async function queryRead<T = RowDataPacket[]>(sql: string, params: unknown[] = []): Promise<T> {
  return runQuery<T>(getReadPool(), sql, params)
}

export async function queryOneRead<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await queryRead<T[]>(sql, params))[0] ?? null
}

async function runQuery<T>(connection: Pool, sql: string, params: unknown[]): Promise<T> {
  // 使用 query 而非 execute：mysql2 的 execute（预处理语句）对 LIMIT ? OFFSET ? 占位符
  // 会触发 "Incorrect arguments to mysqld_stmt_execute" 错误（驱动层参数类型推断问题）。
  // query 仍为参数化查询（客户端转义），不存在 SQL 注入风险。
  const start = Date.now()
  try {
    const [rows] = await withSpan('mysql.query', () => ({
      'db.system.name': 'mysql', 'db.query.text': sanitizeSql(sql)
    }), () => connection.query<RowDataPacket[]>(sql, normalizeParams(params) as never))
    return rows as unknown as T
  } finally {
    const durationMs = Date.now() - start
    if (durationMs > config.database.slowQueryMs) {
      slowQueries.inc()
      logger.warn('检测到慢查询', { durationMs, sql: sanitizeSql(sql) })
    }
  }
}

/**
 * 执行单条查询
 * @param sql - SQL 语句
 * @param params - 参数数组
 * @returns 单条查询结果
 */
export async function queryOne<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<RowDataPacket[]>(sql, params)
  return (rows.length > 0 ? rows[0] : null) as T | null
}

/**
 * 插入数据并返回插入 ID
 * @param sql - INSERT SQL 语句
 * @param params - 参数数组
 * @returns 插入的 ID
 */
export async function insert(sql: string, params: unknown[] = []): Promise<number> {
  const result = await query<ResultSetHeader>(sql, params)
  return result.insertId
}

/**
 * 更新数据并返回影响行数
 * @param sql - UPDATE SQL 语句
 * @param params - 参数数组
 * @returns 影响的行数
 */
export async function update(sql: string, params: unknown[] = []): Promise<number> {
  const result = await query<ResultSetHeader>(sql, params)
  return result.affectedRows
}

/**
 * 删除数据并返回影响行数
 * @param sql - DELETE SQL 语句
 * @param params - 参数数组
 * @returns 影响的行数
 */
export async function remove(sql: string, params: unknown[] = []): Promise<number> {
  const result = await query<ResultSetHeader>(sql, params)
  return result.affectedRows
}

/**
 * 执行事务
 * @param callback - 事务回调函数
 * @returns 事务结果
 */
export async function transaction<T>(callback: (connection: PoolConnection) => Promise<T>, lockName?: string): Promise<T> {
  const connection = await getPool().getConnection()
  let locked = false
  try {
    if (lockName) {
      const [rows] = await connection.execute<RowDataPacket[]>('SELECT GET_LOCK(?, 5) AS acquired', [lockName])
      if (rows[0]?.acquired !== 1) throw new Error('等待数据库操作超时')
      locked = true
    }
    await connection.beginTransaction()
    const result = await withSpan('mysql.transaction', {}, () => callback(connection))
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    // MySQL 命名锁属于连接，提交或回滚不会自动释放。
    if (locked && lockName) {
      try {
        await connection.execute('SELECT RELEASE_LOCK(?)', [lockName])
      } catch (err) {
        connection.destroy()
        logger.error('数据库锁释放失败，连接已丢弃', { error: (err as Error).message })
      }
    }
    connection.release()
  }
}

/**
 * 关闭数据库连接池
 */
/**
 * 带计时监控的查询包装器
 * @description 执行查询并记录慢查询（>500ms），用于性能监控和诊断
 * @param sql - SQL 语句
 * @param params - 参数数组
 * @param options.slowThreshold - 慢查询阈值（ms），默认 500
 * @returns 查询结果
 */
export async function queryWithTiming<T = RowDataPacket[]>(
  sql: string,
  params: unknown[] = [],
  options: { slowThreshold?: number } = {}
): Promise<{ rows: T; durationMs: number }> {
  const { slowThreshold = 500 } = options
  const start = Date.now()

  try {
    const connection = getPool()
    // 同 query：使用 query 避免 execute 对 LIMIT 占位符的不兼容；normalizeParams 转换 ISO 8601 时间
    const [rows] = await withSpan('mysql.query', () => ({
      'db.system.name': 'mysql', 'db.query.text': sanitizeSql(sql)
    }), () => connection.query<RowDataPacket[]>(sql, normalizeParams(params) as never))
    const durationMs = Date.now() - start

    if (durationMs > slowThreshold) {
      slowQueries.inc()
      logger.warn('慢查询', {
        durationMs,
        rowCount: rows.length
      })
    }

    return { rows: rows as unknown as T, durationMs }
  } catch (error) {
    const durationMs = Date.now() - start
    logger.error('查询失败', {
      durationMs
    })
    throw error
  }
}

export async function testReadReplica() {
  if (!readPool) return { status: 'unconfigured', latencyMs: null }
  const start = performance.now()
  try {
    await readPool.query('SELECT 1')
    return { status: 'healthy', latencyMs: Math.round(performance.now() - start) }
  } catch {
    return { status: 'unavailable', latencyMs: Math.round(performance.now() - start) }
  }
}

export async function testConnection(): Promise<boolean> {
  try {
    const connection = await getPool().getConnection()
    try {
      await connection.ping()
    } finally {
      connection.release()
    }
    logger.info('✅ MySQL 数据库连接测试成功')
    return true
  } catch (error) {
    logger.error('❌ MySQL 数据库连接测试失败:', { error: (error as Error).message })
    return false
  }
}

/**
 * 获取连接池状态指标
 * @description 暴露连接池核心指标，用于监控和告警
 * @returns 连接池状态对象
 */
export function getPoolStatus(): {
  readReplicaConfigured: boolean
  totalConnections: number
  activeConnections: number
  idleConnections: number
  waitingRequests: number
  connectionLimit: number
} {
  // 底层队列不可见时，Prometheus 用 NaN，JSON 序列化为 null，告警跳过本次采样。
  const internalPool = pool?.pool as (Pool['pool'] & {
    _connectionQueue?: { length: number }
    _freeConnections?: { length: number }
    _allConnections?: { length: number }
  }) | undefined

  const totalConnections = internalPool?._allConnections?.length ?? NaN
  const freeConnections = internalPool?._freeConnections?.length ?? NaN
  const waitingRequests = internalPool?._connectionQueue?.length ?? NaN
  const connectionLimit = internalPool?.config?.connectionLimit ?? NaN

  return {
    readReplicaConfigured: !!readPool,
    totalConnections,
    activeConnections: totalConnections - freeConnections,
    idleConnections: freeConnections,
    waitingRequests,
    connectionLimit
  }
}

/**
 * 关闭连接池
 * @description 优雅释放连接池资源，用于进程退出或测试清理
 * @returns {Promise<void>}
 */
export async function closePool(): Promise<void> {
  const primary = pool
  const replica = readPool
  pool = readPool = null
  try {
    await replica?.end()
  } finally {
    await primary?.end()
  }
}

export default {
  createPool,
  getPool,
  getReadPool,
  queryRead,
  queryOneRead,
  query,
  queryOne,
  queryWithTiming,
  insert,
  update,
  remove,
  transaction,
  closePool,
  testConnection,
  getPoolStatus
}
