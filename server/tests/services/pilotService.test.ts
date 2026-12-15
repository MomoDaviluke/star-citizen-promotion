/**
 * @file 飞行员服务层单元测试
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
  getPilots,
  getPilotById,
  createPilot,
  updatePilot,
  deletePilot
} = await import('../../src/services/pilotService.ts')

describe('pilotService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getPilots', () => {
    it('应返回飞行员列表，按任务数降序', async () => {
      queryRead.mockResolvedValueOnce([
        { id: 'p1', name: 'Alpha', missions: 100 },
        { id: 'p2', name: 'Beta', missions: 50 }
      ])
      queryOneRead.mockResolvedValueOnce({ total: 2 })

      const result = await getPilots({ limit: 10, offset: 0 })

      expect(result.pilots).toHaveLength(2)
      expect(result.pilots[0].missions).toBe(100)
    })
  })

  describe('getPilotById', () => {
    it('应返回飞行员', async () => {
      queryOneRead.mockResolvedValueOnce({ id: 'p1', name: 'Alpha', callsign: 'WING-1' })

      const result = await getPilotById('p1')

      expect(result.callsign).toBe('WING-1')
    })
  })

  describe('createPilot', () => {
    it.each(['inactive', 'kia'])('创建时写入所选 %s 状态并回读', async status => {
      query.mockResolvedValueOnce({ affectedRows: 1 })
      queryOne.mockResolvedValueOnce({ id: 'saved', status })
      const saved = await createPilot({ name: 'Gamma', callsign: 'NEW-1', ship: 'F8C', status })
      expect(query.mock.calls[0][1].at(-1)).toBe(status)
      expect(saved.status).toBe(status)
    })

    it('应创建新飞行员', async () => {
      query.mockResolvedValueOnce({ affectedRows: 1 })
      queryOne.mockResolvedValueOnce({ id: 'p1', name: 'Gamma', callsign: 'NEW-1' })

      const result = await createPilot({ name: 'Gamma', callsign: 'NEW-1', ship: 'F8C' })
      expect(query.mock.calls[0][1].at(-1)).toBe('active')

      expect(result.callsign).toBe('NEW-1')
    })
  })

  describe('updatePilot', () => {
    it('应更新飞行员', async () => {
      const conn = { execute: jest.fn() }
      conn.execute
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 'p1', missions: 150 }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await updatePilot('p1', { missions: 150 })

      expect(result.missions).toBe(150)
    })

    it('不存在的飞行员应返回 404', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([{ affectedRows: 0 }])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(updatePilot('p99', { missions: 1 }))
        .rejects.toMatchObject({ statusCode: 404 })
    })
  })

  describe('deletePilot', () => {
    it('应删除飞行员', async () => {
      queryOne.mockResolvedValueOnce({ id: 'p1' })
      query.mockResolvedValueOnce({ affectedRows: 1 })

      await expect(deletePilot('p1')).resolves.toBeUndefined()
    })

    it('不存在的飞行员应返回 404', async () => {
      queryOne.mockResolvedValueOnce(null)

      await expect(deletePilot('p99')).rejects.toMatchObject({ statusCode: 404 })
    })
  })
})
