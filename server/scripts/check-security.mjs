// Only run against a freshly migrated throwaway schema.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import request from 'supertest'
import { randomUUID } from 'node:crypto'

assert.equal(process.env.NODE_ENV, 'test')
assert.equal(process.env.DISPOSABLE_MYSQL, 'yes')
assert.equal(process.env.DB_HOST, '127.0.0.1')
assert.equal(process.env.DB_NAME, 'stellar_check_empty')
assert.ok(Number(process.env.DB_PORT) > 1024 && (process.env.DB_PORT !== '3306' || process.env.GITHUB_ACTIONS === 'true'))
process.env.CSRF_STRICT_ORIGIN = 'true'
const dir = mkdtempSync(join(tmpdir(), 'e3-check-'))
process.env.MCP_API_KEYS = ''
process.env.MCP_API_KEYS_FILE = join(dir, 'keys')
const key = randomUUID()
try {
  writeFileSync(process.env.MCP_API_KEYS_FILE, key)
  await import('../src/config/environment.ts')
} finally { rmSync(dir, { recursive: true }) }
const { startWebSocket, closeWebSocket } = await import('../src/websocket.ts')
const { prepareSharedRedis, closeRedis, sharedRedisEnabled, getRedis } = await import('../src/services/ai/redisClient.ts')
if (sharedRedisEnabled()) assert.equal(new URL(process.env.REDIS_URL).hostname, '127.0.0.1')
await prepareSharedRedis()
const { createApp } = await import('../src/app.ts')
const { createPool, closePool, query } = await import('../src/database/pool.ts')
const { mailService } = await import('../src/services/mailService.ts')
const { totp } = await import('../src/services/mfaService.ts')
let link
mailService.sendReset = async (_, url) => { link = new URL(url) }
const { app } = createApp()
const api = request(app)
const prefix = '/api/v1/auth'
const password = 'Test1' + randomUUID()
const email = 'fixture@example.org'
const auth = (path, cookie) => api.post(prefix + path).set('Origin', 'http://localhost:3000').set('Cookie', cookie || '')
const cookies = res => res.headers['set-cookie'].map(x => x.split(';')[0])
await createPool()
const { createWsEventBus } = await import('../src/services/wsEventBus.ts')
const peer = createWsEventBus()
const remoteRevocations = []
if (sharedRedisEnabled()) await peer.start({
  revoke() {}, broadcast() {}, user() {},
  sessionRevoke(id, ids) { remoteRevocations.push({ id, ids }) }
})
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
await startWebSocket(server)
const wait = (socket, event) => once(socket, event, { signal: AbortSignal.timeout(5000) })
async function connect(cookie) {
  const socket = new WebSocket('ws://127.0.0.1:' + server.address().port + '/ws')
  await wait(socket, 'message')
  socket.send(JSON.stringify({ type: 'auth', data: { token: cookie.slice('auth_token='.length) } }))
  assert.equal(JSON.parse((await wait(socket, 'message'))[0]).type, 'auth_success')
  return socket
}
try {
  await api.post('/api/v1/mcp').send({}).expect(401)
  await api.post('/api/v1/mcp').set('Authorization', 'Bearer ' + key).send({ jsonrpc: '2.0', id: 1, method: 'tools/list' }).expect(200)
  console.info('PASS mounted MCP key')
  if (sharedRedisEnabled()) {
    assert.match(await getRedis().info('server'), /redis_version:7\./)
    const { acquireLock, claimPeriod } = await import('../src/utils/distributedLock.ts')
    const job = randomUUID()
    assert.equal(await claimPeriod(acquireLock, job, 86400000), true)
    assert.equal(await claimPeriod(acquireLock, job, 86400000), false)
    const { TokenBudget } = await import('../src/services/ai/tokenBudget.ts')
    const budget = new TokenBudget(5, 100)
    const results = await Promise.allSettled(Array.from({ length: 15 }, () => budget.acquire()))
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 5)
    await budget.charge(100)
    await assert.rejects(new TokenBudget(0, 100).acquire(), { statusCode: 429 })
    console.info('PASS Redis 7 period lock and shared quota')
  }
  assert.equal((await query('SELECT id FROM users')).length, 0)
  const reg = await auth('/register').send({ email, password, username: 'fixture' }).expect(201)
  const [first, refresh] = cookies(reg)
  assert.match(reg.headers['set-cookie'][0], /Max-Age=900/)
  assert.match(reg.headers['set-cookie'][1], /Path=\/api\/v1\/auth\/refresh/)
  await api.post(prefix + '/logout').set('Cookie', first).expect(403)
  await api.post(prefix + '/logout').set('Cookie', first).set('Origin', 'https://other.invalid').expect(403)
  const legacy = await api.post('/api/auth/login').set('Origin', 'http://localhost:3000').send({ email, password }).expect(200)
  assert.match(legacy.headers['set-cookie'][1], /Path=\/api\/auth\/refresh/)
  const other = await api.post('/api/auth/refresh').set('Origin', 'http://localhost:3000').set('Cookie', cookies(legacy)[1]).expect(200)
  assert.match(other.headers['set-cookie'][1], /Path=\/api\/auth\/refresh/)
  const race = await Promise.all([auth('/refresh', refresh), auth('/refresh', refresh)])
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409])
  const conflict = race.find(r => r.status === 409)
  assert.equal(conflict.body.code, 'CONCURRENT_REFRESH')
  assert.equal(conflict.headers['set-cookie'], undefined)
  await api.get(prefix + '/me').set('Cookie', cookies(other)[0]).expect(200)
  assert.equal((await query("SELECT id FROM activity_logs WHERE action='refresh_token_reuse_detected'")).length, 0)
  const [next, rotated] = cookies(race.find(r => r.status === 200))
  assert.notEqual(refresh, rotated)
  await api.get(prefix + '/me').set('Cookie', first).expect(401)
  await api.get(prefix + '/me').set('Cookie', next).expect(200)
  const active = (await api.get(prefix + '/sessions').set('Cookie', next).expect(200)).body.data
  const otherId = active.find(device => !device.isCurrent).id
  const oldId = (await query('SELECT id FROM user_sessions WHERE replaced_by=?', [otherId]))[0].id
  const cleared = await api.delete(prefix + '/sessions/' + oldId).set('Origin', 'http://localhost:3000').set('Cookie', cookies(other)[0]).expect(200)
  assert.equal(cleared.headers['set-cookie'].length, 3)
  await query('UPDATE user_sessions SET revoked_at=DATE_SUB(NOW(), INTERVAL 11 SECOND) WHERE replaced_by IS NOT NULL')
  await auth('/refresh', refresh).expect(401)
  await api.get(prefix + '/me').set('Cookie', next).expect(401)
  assert.equal((await query('SELECT id FROM user_sessions WHERE revoked_at IS NULL')).length, 0)
  assert.equal((await query("SELECT id FROM activity_logs WHERE action='refresh_token_reuse_detected'")).length, 1)
  console.info('PASS rotation, reuse, CSRF, audit')
  const login = async () => cookies(await auth('/login').send({ email, password }).expect(200))[0]
  const a = await login(), b = await login()
  const devices = (await api.get(prefix + '/sessions').set('Cookie', a).expect(200)).body.data
  assert.equal(devices.length, 2)
  assert.doesNotMatch(JSON.stringify(devices), /hash|family/i)
  const wsA = await connect(a), wsB = await connect(b)
  const closed = wait(wsB, 'close')
  await api.delete(prefix + '/sessions/' + devices.find(d => !d.isCurrent).id).set('Origin', 'http://localhost:3000').set('Cookie', a).expect(200)
  assert.equal((await closed)[0], 4001)
  assert.equal(wsA.readyState, WebSocket.OPEN)
  if (sharedRedisEnabled()) {
    for (let i = 0; i < 100 && remoteRevocations.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 20))
    assert.deepEqual(remoteRevocations.at(-1).ids, [devices.find(d => !d.isCurrent).id])
    console.info('PASS Redis 7 WS device revoke across subscribers')
  }
  wsA.close()
  await api.get(prefix + '/me').set('Cookie', b).expect(401)
  await query("UPDATE users SET role='recruiter' WHERE email=?", [email])
  await api.post('/api/v1/admin/clear-cache').set('Origin', 'http://localhost:3000').set('Cookie', a).expect(403)
  await query("UPDATE users SET role='operator' WHERE email=?", [email])
  await api.put('/api/v1/applications/1/status').set('Origin', 'http://localhost:3000').set('Cookie', a).send({ status: 'approved' }).expect(403)
  await query("UPDATE users SET role='super_admin' WHERE email=?", [email])
  await api.get('/api/v1/activity-logs/export?format=csv').set('Cookie', a).expect('Content-Disposition', /attachment/).expect(200)
  console.info('PASS device revocation, RBAC, export')
  await query("UPDATE users SET role='member' WHERE email=?", [email])
  const { secret } = (await auth('/mfa/setup', a).expect(200)).body.data
  const now = Date.now()
  if (now % 30000 > 25000) await new Promise(resolve => setTimeout(resolve, 30001 - now % 30000))
  const time = Date.now()
  await auth('/mfa/verify', a).send({ totpCode: totp(secret, time - 30000) }).expect(200)
  assert.equal((await auth('/login').send({ email, password }).expect(401)).body.code, 'MFA_REQUIRED')
  const credentials = { email, password, totpCode: totp(secret, time) }
  await auth('/login').send(credentials).expect(200)
  await auth('/login').send(credentials).expect(401)
  await auth('/mfa/disable', a).send({ password, totpCode: totp(secret, time + 30000) }).expect(200)
  const unknown = await auth('/password-reset').send({ email: 'unknown@example.org' }).expect(200)
  const known = await auth('/password-reset').send({ email }).expect(200)
  assert.deepEqual(unknown.body, known.body)
  const path = '/password-reset/' + link.searchParams.get('token')
  const newPassword = 'Next1' + randomUUID()
  await auth(path).send({ newPassword }).expect(200)
  await auth(path).send({ password }).expect(400)
  await api.get(prefix + '/me').set('Cookie', a).expect(401)
  const [restored] = cookies(await auth('/login').send({ email, password: newPassword }).expect(200))
  const changed = await api.put(prefix + '/password').set('Origin', 'http://localhost:3000').set('Cookie', restored)
    .send({ currentPassword: newPassword, newPassword: password }).expect(200)
  const [current, currentRefresh] = cookies(changed)
  await api.get(prefix + '/me').set('Cookie', restored).expect(401)
  await api.get(prefix + '/me').set('Cookie', current).expect(200)
  const logout = await auth('/logout', current).expect(200)
  assert.match(logout.headers['set-cookie'][1], /refresh_token=; Path=\/api\/v1\/auth\/refresh/)
  const replay = await auth('/refresh', currentRefresh).expect(401)
  assert.equal(replay.headers['set-cookie'].length, 3)
  assert.equal((await query("SELECT id FROM activity_logs WHERE action='refresh_token_reuse_detected'")).length, 2)
  const [, expired] = cookies(await auth('/login').send({ email, password }).expect(200))
  await query('UPDATE user_sessions SET expires_at=NOW() WHERE revoked_at IS NULL')
  await auth('/refresh', expired).expect(401)
  assert.equal((await query('SELECT id FROM user_sessions WHERE revoked_at IS NULL')).length, 0)
  await query('UPDATE user_sessions SET revoked_at=DATE_SUB(NOW(), INTERVAL 8 DAY)')
  await query('UPDATE password_reset_tokens SET used_at=DATE_SUB(NOW(), INTERVAL 2 DAY)')
  const { startSessionCleanupJob } = await import('../src/services/sessionCleanup.ts')
  const { acquireLock } = await import('../src/utils/distributedLock.ts')
  const stop = startSessionCleanupJob(acquireLock)
  try {
    for (let i = 0; i < 100; i++) {
      if (!(await query('SELECT id FROM password_reset_tokens')).length) break
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    assert.equal((await query('SELECT id FROM user_sessions')).length, 0)
    assert.equal((await query('SELECT id FROM password_reset_tokens')).length, 0)
  } finally { await stop() }
  console.info('PASS password change, manual replay, expiry and cleanup')
  console.info('PASS MFA and one-time password reset')
} finally {
  await peer.close()
  await closeWebSocket()
  server.close()
  await closeRedis()
  await closePool()
}
