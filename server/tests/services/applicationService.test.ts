/**
 * @file 申请服务层单元测试
 */

import { createHash } from 'node:crypto'
import { describe, it, expect, beforeEach, jest } from '@jest/globals'

jest.unstable_mockModule('../../src/config/index.js', () => ({ config: { nodeEnv: 'test' } }))
jest.unstable_mockModule('../../src/utils/logger.js', () => ({ default: { error: jest.fn() } }))

jest.unstable_mockModule('../../src/database/pool.ts', () => ({
  query: jest.fn(),
  queryOne: jest.fn(),
  transaction: jest.fn((cb) => cb({ execute: jest.fn() }))
}))

const { query, queryOne, transaction } = await import('../../src/database/pool.ts')
const {
  getApplications,
  getApplicationById,
  getApplicationByReceipt,
  submitApplication,
  updateApplicationStatus,
  deleteApplication
} = await import('../../src/services/applicationService.ts')

describe('applicationService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getApplications', () => {
    it('公开进度查询只从数据库读取两个展示字段', async () => {
      queryOne.mockResolvedValueOnce({ status: 'pending', created_at: '2026-08-24' })
      const receipt = 'a'.repeat(64)
      await getApplicationByReceipt(receipt)
      const [sql, params] = queryOne.mock.calls[0]
      expect(sql.replace(/\s+/g, ' ').trim()).toMatch(/^SELECT a.status, a.created_at FROM application_receipts r JOIN applications a ON a.id = r.application_id WHERE r.digest = \?$/i)
      expect(params).toEqual([createHash('sha256').update(receipt).digest('hex')])
    })

    it('应返回申请列表', async () => {
      query.mockResolvedValueOnce([{ id: 'a1', name: 'Test' }])
      queryOne.mockResolvedValueOnce({ total: 1 })

      const result = await getApplications({ limit: 10, offset: 0 })

      expect(result.applications).toHaveLength(1)
    })
  })

  describe('getApplicationById', () => {
    it('应返回申请详情', async () => {
      queryOne.mockResolvedValueOnce({ id: 'a1', name: 'Test', reviewer_name: 'Admin' })

      const result = await getApplicationById('a1')

      expect(result.reviewer_name).toBe('Admin')
    })
  })

  describe('submitApplication', () => {
    it('应成功提交申请', async () => {
      const conn = { execute: jest.fn() }
      conn.execute
        .mockResolvedValueOnce([[]]) // 无重复申请
        .mockResolvedValueOnce([{ insertId: 'a1' }])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 'a1', status: 'pending' }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await submitApplication({
        name: 'Test',
        email: 'test@e.com',
        discord: 'test#1234',
        experience: '100h',
        availability: 'flexible',
        reason: 'Join team'
      })

      expect(result.status).toBe('pending')
      expect(result.receipt).toMatch(/^[0-9a-f]{64}$/)
      expect(conn.execute.mock.calls[2][1]).toEqual([createHash('sha256').update(result.receipt).digest('hex'), result.id])
      expect(JSON.stringify(conn.execute.mock.calls)).not.toContain(result.receipt)
    })

    it('写入凭据失败时让事务回滚，不返回伪回执', async () => {
      const execute = jest.fn().mockResolvedValueOnce([[]]).mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockRejectedValueOnce(new Error('receipt unavailable'))
      transaction.mockImplementationOnce(async (cb) => cb({ execute }))
      await expect(submitApplication({ name: 'Test', email: 'test@example.invalid' })).rejects.toThrow('receipt unavailable')
      expect(transaction).toHaveBeenCalledTimes(1)
    })

    it('24小时内重复申请应返回冲突', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([[{ id: 'a1', created_at: new Date() }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(submitApplication({ name: 'Test', email: 'test@e.com' }))
        .rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('updateApplicationStatus', () => {
    it('应更新申请状态', async () => {
      const conn = { execute: jest.fn() }
      conn.execute
        .mockResolvedValueOnce([[{ id: 'a1', status: 'pending' }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 'a1', status: 'approved', reviewer_name: 'Admin' }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await updateApplicationStatus('a1', 'approved', 'u1', 'Welcome')

      expect(result.status).toBe('approved')
    })

    it('不存在的申请应返回 404', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([[]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(updateApplicationStatus('a99', 'approved', 'u1'))
        .rejects.toMatchObject({ statusCode: 404 })
    })
  })

  describe('deleteApplication', () => {
    it('应删除申请', async () => {
      queryOne.mockResolvedValueOnce({ id: 'a1' })
      query.mockResolvedValueOnce({ affectedRows: 1 })

      await expect(deleteApplication('a1')).resolves.toBeUndefined()
    })

    it('不存在的申请应返回 404', async () => {
      queryOne.mockResolvedValueOnce(null)

      await expect(deleteApplication('a99')).rejects.toMatchObject({ statusCode: 404 })
    })
  })
})
