/**
 * @file 认证服务层单元测试
 * @description 测试 authService.js 的业务逻辑（mock 数据库层）
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

// Mock 数据库层
jest.unstable_mockModule('../../src/database/pool.ts', () => ({
  query: jest.fn(),
  queryOne: jest.fn(),
  transaction: jest.fn((cb) => cb({
    execute: jest.fn()
  }))
}))

// Mock config
jest.unstable_mockModule('../../src/config/index.ts', () => ({
  config: {
    bcrypt: { saltRounds: 10 },
    jwt: { secret: 'test-secret', expiresIn: '7d' }
  }
}))

const { query, queryOne, transaction } = await import('../../src/database/pool.ts')
const { config } = await import('../../src/config/index.ts')
const {
  registerUser,
  loginUser,
  getUserById,
  updateUserProfile,
  changePassword,
  revokeUserSessions,
  refreshUserToken
} = await import('../../src/services/authService.ts')

describe('authService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('registerUser', () => {
    it('应成功注册新用户', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([[]]) // 无重复用户
      conn.execute.mockResolvedValueOnce([{ affectedRows: 1 }]) // INSERT 成功
      conn.execute.mockResolvedValueOnce([[{ id: 'u1', username: 'test', email: 't@e.com', role: 'member' }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await registerUser({
        username: 'test',
        email: 't@e.com',
        password: 'TestPass123'
      })

      expect(result.user).toBeDefined()
      expect(jwt.decode(result.token)).toMatchObject({ tokenVersion: 1 })
      expect(conn.execute).toHaveBeenCalledTimes(3)
    })

    it('重复用户应抛出冲突错误', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([[{ id: 'u1' }]]) // 已有用户

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(registerUser({
        username: 'test',
        email: 't@e.com',
        password: 'TestPass123'
      })).rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('loginUser', () => {
    it('有效凭证应返回用户和令牌', async () => {
      const passwordHash = await bcrypt.hash('TestPass123', 10)
      queryOne.mockResolvedValueOnce({
        id: 'u1',
        username: 'test',
        email: 't@e.com',
        role: 'member',
        avatar: null,
        token_version: 4, password_hash: passwordHash
      })

      transaction.mockImplementationOnce(cb => cb({ execute: jest.fn().mockResolvedValueOnce([[{ token_version: 4 }]]) }))
      const result = await loginUser('t@e.com', 'TestPass123')

      expect(result.user).toBeDefined()
      expect(jwt.decode(result.token)).toMatchObject({ tokenVersion: 4 })
    })

    it('无效邮箱应返回 401', async () => {
      queryOne.mockResolvedValueOnce(null)

      await expect(loginUser('unknown@e.com', 'pass')).rejects.toMatchObject({ statusCode: 401 })
    })

    it('错误密码应返回 401', async () => {
      const passwordHash = await bcrypt.hash('CorrectPass123', 10)
      queryOne.mockResolvedValueOnce({
        id: 'u1',
        password_hash: passwordHash
      })

      await expect(loginUser('t@e.com', 'WrongPass123')).rejects.toMatchObject({ statusCode: 401 })
    })
  })

  describe('getUserById', () => {
    it('应返回用户信息', async () => {
      queryOne.mockResolvedValueOnce({ id: 'u1', username: 'test' })

      const result = await getUserById('u1')

      expect(result).toMatchObject({ id: 'u1', username: 'test' })
    })
  })

  describe('updateUserProfile', () => {
    it('应更新用户资料', async () => {
      const conn = { execute: jest.fn() }
      conn.execute
        .mockResolvedValueOnce([[]]) // 用户名不重复
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 'u1', username: 'newname', email: 't@e.com' }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await updateUserProfile('u1', { username: 'newname' })

      expect(result.username).toBe('newname')
      expect(conn.execute.mock.calls[1][0]).not.toContain('avatar')
    })

    it('单独移除头像写入 NULL，不更改用户名', async () => {
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 'u1', username: 'nimi', avatar: null }]])
      transaction.mockImplementationOnce(async (cb) => cb(conn))

      const result = await updateUserProfile('u1', { avatar: null })

      expect(conn.execute.mock.calls[0][0]).toContain('SET avatar = ?')
      expect(conn.execute.mock.calls[0][1]).toEqual([null, 'u1'])
      expect(result.avatar).toBeNull()
    })

    it('无更新内容应返回 400', async () => {
      const conn = { execute: jest.fn() }
      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(updateUserProfile('u1', {})).rejects.toMatchObject({ statusCode: 400 })
    })
  })

  describe('changePassword', () => {
    it('正确当前密码应修改成功', async () => {
      const passwordHash = await bcrypt.hash('OldPass123', 10)
      const conn = { execute: jest.fn() }
      conn.execute
        .mockResolvedValueOnce([[{ password_hash: passwordHash }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      conn.execute.mockResolvedValueOnce([[{ token_version: 5 }]])
      const { token } = await changePassword('u1', 'OldPass123', 'NewPass123')
      expect(conn.execute.mock.calls[1][0]).toContain('token_version = token_version + 1')
      expect(jwt.decode(token)).toMatchObject({ tokenVersion: 5 })
    })

    it('错误当前密码应返回 401', async () => {
      const passwordHash = await bcrypt.hash('OldPass123', 10)
      const conn = { execute: jest.fn() }
      conn.execute.mockResolvedValueOnce([[{ password_hash: passwordHash }]])

      transaction.mockImplementationOnce(async (cb) => cb(conn))

      await expect(changePassword('u1', 'WrongPass123', 'NewPass123')).rejects.toMatchObject({ statusCode: 401 })
    })
  })

  describe('refreshUserToken', () => {
    it('有效令牌应返回新令牌', async () => {
      const execute = jest.fn().mockResolvedValueOnce([[{ user_id: 'u1' }]])
        .mockResolvedValueOnce([[{ token_version: 4 }]]).mockResolvedValueOnce([[{ id: 's1', token_family: 'family' }]])
      transaction.mockImplementationOnce(cb => cb({ execute }))
      const result = await refreshUserToken('a'.repeat(64))
      expect(result.refreshToken).toHaveLength(64)
      expect(execute.mock.calls[4][1]).not.toContain(result.refreshToken)

      expect(result.token).toBeDefined()
    })

    it('无效令牌应返回 401', async () => {
      await expect(refreshUserToken('invalid-token')).rejects.toMatchObject({ statusCode: 401 })
    })

    it('过期令牌应返回 401', async () => {
      const token = jwt.sign({ userId: 'u1', tokenVersion: 4 }, config.jwt.secret, { expiresIn: '-1s', issuer: 'star-citizen-api' })

      await expect(refreshUserToken(token)).rejects.toMatchObject({ statusCode: 401 })
    })
  })
})

it('revokes sessions and rejects refresh with the previous JWT', async () => {
  const old = jwt.sign({ userId: 'u1', tokenVersion: 4 }, config.jwt.secret, { issuer: 'star-citizen-api' })
  const execute = jest.fn()
  transaction.mockImplementationOnce(cb => cb({ execute }))
  await revokeUserSessions('u1')
  expect(execute).toHaveBeenCalledWith(expect.stringContaining('token_version = token_version + 1'), ['u1'])
  queryOne.mockResolvedValueOnce({ id: 'u1', token_version: 5 })
  await expect(refreshUserToken(old)).rejects.toMatchObject({ statusCode: 401 })
})

it.each(['old', 'live', 'other'])('按设备轮换链判断当前凭证 %s 是否需要清理', async current => {
  const { revokeDevice } = await import('../../src/services/sessionService.ts')
  const execute = jest.fn().mockResolvedValueOnce([[{ id: 'u' }]])
    .mockResolvedValueOnce([[{ id: 'old', token_family: 'f', revoked_at: new Date() }, { id: 'live', token_family: 'f', revoked_at: null }]])
    .mockResolvedValueOnce([{ affectedRows: 1 }])
  transaction.mockImplementationOnce(cb => cb({ execute }))
  await expect(revokeDevice('u', 'old', current)).resolves.toEqual({ tokenFamily: 'f', revokedIds: ['old', 'live'], revokedCurrent: current !== 'other' })
  expect(execute.mock.calls[0][0]).toMatch(/users.*FOR UPDATE/)
  expect(execute.mock.calls[1][1]).toEqual(['old', 'u'])
})

it('宽限期内没有活跃后继时仍按重放吊销', async () => {
  const execute = jest.fn().mockResolvedValueOnce([[{ user_id: 'u' }]])
    .mockResolvedValueOnce([[{ token_version: 1 }]])
    .mockResolvedValueOnce([[{ revoked_at: new Date(), recent: 1, replaced_by: 'gone', token_family: 'family' }]])
    .mockResolvedValueOnce([[]])
  transaction.mockImplementationOnce(cb => cb({ execute }))
  await expect(refreshUserToken('b'.repeat(64))).resolves.toEqual({ reuse: 'u' })
  expect(execute.mock.calls[4][1]).toEqual(['family'])
  expect(execute.mock.calls[5][0]).toMatch(/UPDATE users SET token_version/)
})
