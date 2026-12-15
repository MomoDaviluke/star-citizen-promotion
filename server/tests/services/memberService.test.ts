/**
 * @file 成员服务层单元测试
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'

jest.unstable_mockModule('../../src/database/pool.ts', () => ({
  queryRead: jest.fn(),
  queryOneRead: jest.fn(),
  query: jest.fn(),
  queryOne: jest.fn(),
  transaction: jest.fn((cb) => cb({ execute: jest.fn() }))
}))

const { queryRead, queryOneRead, query, queryOne, transaction } = await import('../../src/database/pool.ts')
const {
  getMembers,
  getMemberById,
  createMember,
  updateMember,
  deleteMember
} = await import('../../src/services/memberService.ts')

describe('memberService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getMembers', () => {
    it('应返回成员列表和分页', async () => {
      queryRead.mockResolvedValueOnce([{ id: 'm1', name: 'Echo' }])
      queryOneRead.mockResolvedValueOnce({ total: 1 })

      const result = await getMembers({ limit: 10, offset: 0 })

      expect(result.members).toHaveLength(1)
      expect(result.pagination.total).toBe(1)
      expect(result.pagination.hasMore).toBe(false)
    })

    it('应支持状态筛选', async () => {
      queryRead.mockResolvedValueOnce([])
      queryOneRead.mockResolvedValueOnce({ total: 0 })

      await getMembers({ status: 'active', limit: 10, offset: 0 })

      expect(queryRead).toHaveBeenCalledWith(
        expect.stringContaining('WHERE status = ?'),
        expect.arrayContaining(['active'])
      )
    })
  })

  describe('getMemberById', () => {
    it('应返回成员', async () => {
      queryOneRead.mockResolvedValueOnce({ id: 'm1', name: 'Echo' })

      const result = await getMemberById('m1')

      expect(result.name).toBe('Echo')
    })
  })

  describe('createMember', () => {
    it.each(['inactive', 'retired'])('创建时写入所选 %s 状态并回读', async status => {
      query.mockResolvedValueOnce({ affectedRows: 1 })
      queryOne.mockResolvedValueOnce({ id: 'saved', status })
      const saved = await createMember({ name: 'Nova', role: '后勤', status })
      expect(query.mock.calls[0][1].at(-1)).toBe(status)
      expect(saved.status).toBe(status)
    })

    it('应创建新成员', async () => {
      query.mockResolvedValueOnce({ affectedRows: 1 })
      queryOne.mockResolvedValueOnce({ id: 'm1', name: 'Nova', role: '后勤' })

      const result = await createMember({ name: 'Nova', role: '后勤' })
      expect(query.mock.calls[0][1].at(-1)).toBe('active')

      expect(result.name).toBe('Nova')
    })
  })

  describe('updateMember', () => {
    it('应更新成员', async () => {
      const conn = { execute: jest.fn() }
      conn.execute
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 'm1', name: 'Echo Updated' }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await updateMember('m1', { name: 'Echo Updated' })

      expect(result.name).toBe('Echo Updated')
    })

    it('不存在的成员应返回 404', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([{ affectedRows: 0 }])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(updateMember('m99', { name: 'Test' })).rejects.toMatchObject({ statusCode: 404 })
    })

    it('无更新内容应返回 400', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([{ affectedRows: 0 }])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(updateMember('m1', {})).rejects.toMatchObject({ statusCode: 400 })
    })
  })

  describe('deleteMember', () => {
    it('应删除成员', async () => {
      queryOne.mockResolvedValueOnce({ id: 'm1', name: 'Echo' })
      query.mockResolvedValueOnce({ affectedRows: 1 })

      await expect(deleteMember('m1')).resolves.toBeUndefined()
    })

    it('不存在的成员应返回 404', async () => {
      queryOne.mockResolvedValueOnce(null)

      await expect(deleteMember('m99')).rejects.toMatchObject({ statusCode: 404 })
    })
  })
})
