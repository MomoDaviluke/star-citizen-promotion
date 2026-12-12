/**
 * @file 申请业务服务层
 * @description 封装入队申请业务逻辑，支持事务保护
 * @module server/services/applicationService
 */

import { v4 as uuidv4 } from 'uuid'
import { createHash, randomBytes } from 'node:crypto'
import { PoolConnection, RowDataPacket } from 'mysql2/promise'
import { query, queryOne, transaction } from '../database/pool.js'
import { paginatedQuery } from '../database/paginatedQuery.js'
import { ApiError } from '../middleware/errorHandler.js'

export interface Application {
  id: string
  name: string
  email: string
  discord: string | null
  experience: string | null
  availability: string | null
  reason: string | null
  status: string
  reviewedBy: string | null
  reviewedAt: string | null
  note: string | null
  reviewerName?: string | null
  created_at: Date | string
}

export interface GetApplicationsOptions {
  search?: string
  status?: string
  limit: number
  offset: number
}

export interface PaginatedApplications {
  applications: Application[]
  pagination: {
    total: number
    limit: number
    offset: number
    hasMore: boolean
  }
}

/** 获取申请列表（分页，含审核人 JOIN） */
export async function getApplications({ status, search, limit, offset }: GetApplicationsOptions): Promise<PaginatedApplications> {
  const conditions: string[] = []
  const params: unknown[] = []

  if (status) {
    conditions.push('a.status = ?')
    params.push(status)
  }

  if (search) {
    conditions.push('(LOCATE(?, a.name) > 0 OR LOCATE(?, a.email) > 0)')
    params.push(search, search)
  }

  const result = await paginatedQuery<Application>({
    select: 'SELECT a.*, u.username as reviewer_name',
    from: 'applications a LEFT JOIN users u ON a.reviewed_by = u.id',
    conditions,
    params,
    // count 复用带别名的 FROM：countFrom（无别名表名）无法承接
    // `a.` 前缀的 WHERE 条件，会导致 Unknown column 'a.status'（users 为多对一 JOIN，不放大行数）
    orderBy: 'a.created_at DESC, a.id',
    orderDir: 'DESC',
    limit,
    offset
  })

  return {
    applications: result.rows,
    pagination: result.pagination
  }
}

/**
 * 通过 ID 获取申请
 */
export async function getApplicationById(id: string): Promise<Application | null> {
  return queryOne<Application>(
    `SELECT a.*, u.username as reviewer_name
     FROM applications a
     LEFT JOIN users u ON a.reviewed_by = u.id
     WHERE a.id = ?`,
    [id]
  )
}

export interface PublicApplicationStatus {
  status: string
  created_at: string | Date
}

function receiptDigest(receipt: string): string {
  return createHash('sha256').update(receipt).digest('hex')
}

/** A random receipt addresses exactly one application; email never authorizes lookup. */
export async function getApplicationByReceipt(receipt: string): Promise<PublicApplicationStatus | null> {
  return queryOne<PublicApplicationStatus>(
    `SELECT a.status, a.created_at
     FROM application_receipts r
     JOIN applications a ON a.id = r.application_id
     WHERE r.digest = ?`,
    [receiptDigest(receipt)]
  )
}

type Submission = Pick<Application, 'id' | 'status' | 'created_at'> & { receipt: string }

/**
 * 提交入队申请
 */
export async function submitApplication(data: {
  name: string
  email: string
  discord?: string
  experience?: string
  availability?: string
  reason?: string
}): Promise<Submission> {
  const email = data.email.trim().toLowerCase()
  const lockName = createHash('sha256').update('applications:' + email).digest('hex')
  return transaction<Submission>(async (conn: PoolConnection) => {
    const { name, discord, experience, availability, reason } = data

    const [recentRows] = await conn.execute<RowDataPacket[]>(
      `SELECT id, created_at FROM applications
       WHERE email = ? AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
      [email]
    )

    if (recentRows.length > 0) {
      throw ApiError.conflict('您已提交过申请，请等待审核')
    }

    const id = uuidv4()

    await conn.execute(
      `INSERT INTO applications (id, name, email, discord, experience, availability, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, email, discord ?? null, experience ?? null, availability ?? null, reason ?? null, 'pending']
    )

    // Both records commit together. Only the original 201 response contains this secret.
    const receipt = randomBytes(32).toString('hex')
    await conn.execute(
      'INSERT INTO application_receipts (digest, application_id) VALUES (?, ?)',
      [receiptDigest(receipt), id]
    )
    const [rows] = await conn.execute<RowDataPacket[]>(
      'SELECT id, status, created_at FROM applications WHERE id = ?', [id]
    )
    const { status, created_at } = rows[0]
    return { id, status, created_at, receipt }
  }, lockName)
}

/**
 * 更新申请状态
 */
export async function updateApplicationStatus(
  id: string,
  status: string,
  reviewerId: string,
  note?: string
): Promise<Application> {
  return transaction<Application>(async (conn: PoolConnection) => {
    const [existingRows] = await conn.execute<RowDataPacket[]>('SELECT * FROM applications WHERE id = ?', [id])

    if (existingRows.length === 0) {
      throw ApiError.notFound('申请不存在')
    }

    await conn.execute(
      `UPDATE applications
       SET status = ?, reviewed_by = ?, reviewed_at = NOW(), note = ?
       WHERE id = ?`,
      [status, reviewerId, note ?? null, id]
    )

    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT a.*, u.username as reviewer_name
       FROM applications a
       LEFT JOIN users u ON a.reviewed_by = u.id
       WHERE a.id = ?`,
      [id]
    )

    return rows[0] as Application
  })
}

/**
 * 删除申请
 */
export async function deleteApplication(id: string): Promise<void> {
  const existingApplication = await queryOne<Application>('SELECT * FROM applications WHERE id = ?', [id])

  if (!existingApplication) {
    throw ApiError.notFound('申请不存在')
  }

  await query('DELETE FROM applications WHERE id = ?', [id])
}
