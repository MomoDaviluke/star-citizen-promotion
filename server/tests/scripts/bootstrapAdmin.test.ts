import { jest } from '@jest/globals'
import bcrypt from 'bcryptjs'
import { bootstrapAdmin } from '../../src/scripts/bootstrapAdmin.js'

const email = 'admin@example.org'
const options = { mode: 'create', email, username: 'operator', password: '{{SECRET_prad7p1f}}' } as const

function setup(rows: object[]) {
  const execute = jest.fn().mockResolvedValueOnce([rows]).mockResolvedValue([{ affectedRows: 1 }])
  const transaction = jest.fn(async callback => callback({ execute }))
  return { transaction, execute }
}

it('promotes an existing user and invalidates previous sessions', async () => {
  const deps = setup([{ id: 'u1', role: 'member' }])
  await bootstrapAdmin({ mode: 'promote', email }, deps)
  expect(deps.execute).toHaveBeenLastCalledWith(expect.stringMatching(/UPDATE users SET role = 'admin'.*token_version/), ['u1'])
})

it('never creates a missing promotion target', async () => {
  const deps = setup([])
  await expect(bootstrapAdmin({ mode: 'promote', email }, deps)).rejects.toThrow(/不存在/)
  expect(deps.execute).toHaveBeenCalledTimes(1)
})

it('refuses to create another admin', async () => {
  const deps = setup([{ id: 'admin' }])
  await expect(bootstrapAdmin(options, deps)).rejects.toThrow(/已有管理员/)
  expect(deps.execute).toHaveBeenCalledTimes(1)
})

it.each(['', 'Short1', 'onlylowercase1', 'ONLYUPPERCASE1', 'NoDigitsAtAll', 'Aa1' + 'x'.repeat(70)])('rejects unsafe password #%#', async password => {
  const deps = setup([])
  await expect(bootstrapAdmin({ ...options, password }, deps)).rejects.toThrow(/密码/)
  expect(deps.transaction).not.toHaveBeenCalled()
})

it('serializes first creation and stores only a bcrypt hash', async () => {
  const deps = setup([])
  await bootstrapAdmin(options, deps)
  expect(deps.transaction).toHaveBeenCalledWith(expect.any(Function), 'bootstrap-admin')
  expect(deps.execute.mock.calls[0][0]).toContain("role = 'admin'")
  const [sql, values] = deps.execute.mock.calls[1]
  expect(sql).toContain('INSERT INTO users')
  expect(sql).toContain("'admin'")
  expect(values).not.toContain(options.password)
  expect(await bcrypt.compare(options.password, values[3])).toBe(true)
})
