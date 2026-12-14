import { jest } from '@jest/globals'
import express from 'express'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import bcrypt from 'bcryptjs'

// Keep routing, cookie parsing, JWT verification and password hashing real.
const user = { id: 'u1', role: 'member', token_version: 1, password_hash: await bcrypt.hash('FirstPass123', 4) }
const execute = async (sql: string, params: string[]) => {
  if (sql.startsWith('SELECT')) return [[{ ...user }]]
  if (sql.includes('token_version = token_version + 1')) user.token_version++
  if (sql.includes('SET password_hash')) user.password_hash = params[0]
  return [{ affectedRows: 1 }]
}
jest.unstable_mockModule('../../src/database/pool.js', () => ({
  queryOne: async () => ({ ...user }),
  query: execute,
  transaction: async callback => callback({ execute })
}))
const { default: auth } = await import('../../src/routes/auth.js')

it('rejects old cookies on both /me and /refresh after password rotation and logout', async () => {
  const app = express()
  app.use(express.json(), cookieParser(), auth)
  app.use((err, _req, res, _next) => res.sendStatus(err.statusCode || 500))
  const client = request(app)
  const login = await client.post('/login').send({ email: 'test@example.org', password: 'FirstPass123' }).expect(200)
  const old = login.headers['set-cookie'][0].split(';')[0]
  await client.get('/me').set('Cookie', old).expect(200)
  const changed = await client.put('/password').set('Cookie', old)
    .send({ currentPassword: 'FirstPass123', newPassword: 'SecondPass123' }).expect(200)
  const current = changed.headers['set-cookie'][0].split(';')[0]
  await client.get('/me').set('Cookie', old).expect(401)
  await client.post('/refresh').set('Cookie', old).expect(401)
  await client.get('/me').set('Cookie', current).expect(200)
  await client.post('/logout').set('Cookie', current).expect(200)
  await client.get('/me').set('Cookie', current).expect(401)
  await client.post('/refresh').set('Cookie', current).expect(401)
})
