import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import express from 'express'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import { csrfOriginGuard } from '../src/middleware/csrfOriginGuard.js'
import { createMcpRouter } from '../src/routes/mcp.js'
import { jest } from '@jest/globals'

import { totp, validCode, encrypt, decrypt, base32, decode32 } from '../src/services/mfaService.js'
import { permissionsFor } from '../src/config/permissions.js'
import { loadSecretFiles } from '../src/config/environment.js'
import { InMemoryOidcChallengeStore, StandardOidcAdapter } from '../src/services/oidcAdapter.js'
import { TokenBudget } from '../src/services/ai/tokenBudget.js'
import { csvCell } from '../src/routes/activityLogs.js'

it('RFC 6238 SHA1 vector and authenticated storage', () => {
  const raw = Buffer.from('12345678901234567890')
  const secret = base32(raw)
  expect(decode32(secret)).toEqual(raw)
  expect(totp(secret, 59000)).toBe('287082')
  const box = encrypt(secret)
  expect(box).toMatch(/^v1:/)
  expect(decrypt(box.slice(3))).toBe(secret)
  const step = Math.floor(Date.now() / 30000)
  expect(validCode(box, totp(secret, step * 30000))).toBe(step)
  expect(decrypt(box)).toBe(secret)
  expect(() => decrypt(box.slice(2))).toThrow()
})
it('restricts delegated roles', () => {
  expect(permissionsFor('recruiter')).toEqual(['applications:read','applications:review','members:write'])
  expect(permissionsFor('operator')).not.toContain('applications:review')
  expect(permissionsFor('guest')).toEqual([])
  expect(permissionsFor('super_admin')).toHaveLength(14)
})
it('loads mounted secrets and respects explicit values', () => {
  const env = { A_FILE: 'package.json', B_FILE: 'missing', B: 'override', A: '' }
  loadSecretFiles(env)
  expect(JSON.parse(env.A!)).toHaveProperty('name')
  expect(() => loadSecretFiles({ KEY_FILE: 'missing' })).toThrow('KEY_FILE')
})
it('blocks excess requests and tokens without Redis', async () => {
  const budget = new TokenBudget(2, 10)
  await budget.acquire()
  await budget.charge(10)
  await expect(budget.acquire()).rejects.toMatchObject({ statusCode: 429 })
  const requests = new TokenBudget(1, 0)
  await requests.acquire()
  await expect(requests.acquire()).rejects.toMatchObject({ statusCode: 429 })
})
it.each([' =', '  +', '\n', '=', '+', '-', '@', '\t', '\r'])('escapes formula %s', prefix => {
  expect(csvCell(prefix + 'x')).toBe('"' + "'" + prefix + 'x"')
})
it('disables OIDC without issuer', async () => {
  await expect(new StandardOidcAdapter({}).authorize()).rejects.toThrow(/OIDC/)
})

it('requires trusted origins on cookie mutations only', async () => {
  const app = express().use(cookieParser()).use(csrfOriginGuard(true)).use((_req, res) => res.sendStatus(204))
  const post = () => request(app).post('/').set('Cookie', 'refresh_token=x')
  await post().expect(403)
  await post().set('Origin', 'https://other.invalid').set('Referer', 'http://localhost:3000/').expect(403)
  await post().set('Referer', 'not-a-url').expect(403)
  await post().set('Referer', 'http://localhost:3000/path').expect(204)
  await post().set('Origin', 'http://localhost:3000').expect(204)
  await request(app).get('/').set('Cookie','auth_token=x').expect(204)
  await request(app).post('/').set('Authorization','Bearer x').expect(204)
})
it('gates MCP with multiple keys without leaking them', async () => {
  const old = process.env.MCP_API_KEYS
  const dir = mkdtempSync(join(tmpdir(), 'e3-'))
  const keys = join(dir, 'keys')
  try {
    writeFileSync(keys, '  ')
    expect(() => loadSecretFiles({ KEY_FILE: keys })).toThrow('内容为空 KEY_FILE')
    writeFileSync(keys, 'first,second')
    const env = { MCP_API_KEYS: '', MCP_API_KEYS_FILE: keys }
    loadSecretFiles(env)
    process.env.MCP_API_KEYS = env.MCP_API_KEYS
    const app = express().use(express.json()).use(createMcpRouter({mcpServer: { handleRequest: async () => ({}) } as never}))
    const info = await request(app).get('/')
    expect(info.body.authRequired).toBe(true)
    expect(info.text).not.toContain('second')
    await request(app).post('/').send({}).expect(401)
    await request(app).post('/').set('Authorization','Bearer wrong').send({}).expect(401)
    await request(app).post('/').set('Authorization','Bearer second').send({}).expect(200)
  } finally {
    rmSync(dir, { recursive: true })
    if (old === undefined) delete process.env.MCP_API_KEYS
    else process.env.MCP_API_KEYS = old
  }
})
it('uses PKCE, state and issuer checks', async () => {
  const issuer = 'https://id.invalid'
  const adapter = new StandardOidcAdapter({ issuer, clientId: 'web', redirectUri: 'https://app.invalid/cb' })
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ issuer, jwks_uri: issuer + '/keys', authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token' }))
  try {
    const challenge = await adapter.authorize()
    const params = new URL(challenge.url).searchParams
    expect(params.get('code_challenge_method')).toBe('S256')
    expect(params.get('nonce')).toBe(challenge.nonce)
    expect(params.get('state')).toBe(challenge.state)
    await expect(adapter.callback('code', 'wrong', challenge)).rejects.toThrow(/state/)
    expect(fetch).toHaveBeenCalledTimes(1)
    fetch.mockResolvedValueOnce(Response.json({ issuer: 'wrong' }))
    await expect(adapter.authorize()).rejects.toThrow(/issuer/)
  } finally { fetch.mockRestore() }
})

it('verifies a signed OIDC ID token, rejects nonce mismatch and excludes unverified e-mail', async () => {
  const issuer = 'https://id.invalid'
  const store = new InMemoryOidcChallengeStore()
  const adapter = new StandardOidcAdapter({ issuer, clientId: 'app', redirectUri: 'https://app.invalid/cb' }, store)
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const key = await exportJWK(publicKey)
  const challenge = { state: 'state', nonce: 'nonce', verifier: 'secret' }
  const jwt = await new SignJWT({ nonce: challenge.nonce, name: 'test', email: 'unverified@example.org' })
    .setProtectedHeader({ alg: 'RS256' }).setIssuedAt().setExpirationTime('1m')
    .setIssuer(issuer).setSubject('subject').setAudience('app').sign(privateKey)
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
    if (String(url).endsWith('/keys')) return Response.json({ keys: [key] })
    if (String(url).endsWith('/token')) {
      expect(String(options?.body)).toContain('code_verifier=secret')
      return Response.json({ id_token: jwt })
    }
    return Response.json({ issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token', jwks_uri: issuer + '/keys' })
  })
  try {
    store.save(challenge)
    await expect(adapter.callback('code', 'state', challenge)).resolves.toEqual({ issuer, sub: 'subject', name: 'test', email: undefined })
    await expect(adapter.callback('code', 'state', challenge)).rejects.toThrow(/state/)
    store.save({ ...challenge, nonce: 'other' })
    await expect(adapter.callback('code', 'state', { ...challenge, nonce: 'other' })).rejects.toThrow(/claims/)
  } finally { fetch.mockRestore() }
})

it('rejects non-access JWT types, keeps legacy tokens and validates session claims', async () => {
  const { generateToken, verifyToken } = await import('../src/utils/jwt.js')
  const legacy = { userId: 'test', tokenVersion: 1 }
  expect(verifyToken(generateToken(legacy))).toEqual(legacy)
  expect(() => verifyToken(generateToken({ ...legacy, type: 'refresh' } as never))).toThrow()
  expect(() => verifyToken(generateToken({ ...legacy, sid: '' }))).toThrow()
})

it('limits discovery and consumes each challenge once', async () => {
  const issuer = 'https://id.invalid'
  const adapter = new StandardOidcAdapter({ issuer, clientId: 'app', redirectUri: 'https://app.invalid/cb' })
  const fetch = jest.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ issuer, authorization_endpoint: issuer, token_endpoint: 'https://evil.invalid', jwks_uri: issuer }))
    .mockResolvedValueOnce(new Response(' '.repeat(65537)))
  try {
    await expect(adapter.authorize()).rejects.toThrow(/origin/)
    await expect(adapter.authorize()).rejects.toThrow(/size/)
    expect(fetch.mock.calls[0][1]).toMatchObject({ redirect: 'error', signal: expect.any(AbortSignal) })
  } finally { fetch.mockRestore() }
  const store = new InMemoryOidcChallengeStore(100)
  const challenge = { state: 's', nonce: 'n', verifier: 'v' }
  store.save(challenge)
  expect(store.consume('s')).toEqual(challenge)
  expect(store.consume('s')).toBeUndefined()
  store.save(challenge)
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 101)
  try { expect(store.consume('s')).toBeUndefined() } finally { clock.mockRestore() }
})

it('divides degraded quota and supports fail closed', async () => {
  const budget = new TokenBudget(2, 0)
  await budget.acquire()
  await expect(budget.acquire()).rejects.toMatchObject({ statusCode: 429 })
  const env = jest.replaceProperty(process, 'env', { ...process.env, LLM_BUDGET_FAIL_CLOSED: 'true' })
  try { await expect(new TokenBudget(10, 0).acquire()).rejects.toMatchObject({ statusCode: 429 }) }
  finally { env.restore() }
})

it('rejects legacy tokens in production in HTTP and session checks', async () => {
  const { generateToken, verifyToken } = await import('../src/utils/jwt.js')
  const { activeSession } = await import('../src/services/activeSession.js')
  const { authenticate } = await import('../src/middleware/auth.js')
  const token = generateToken({ userId: 'test', tokenVersion: 1 })
  const env = jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'production', ALLOW_LEGACY_TOKENS: 'false' })
  try {
    expect(() => verifyToken(token)).toThrow()
    expect(await activeSession('test')).toBe(false)
    await request(express().use(authenticate).use((_err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.sendStatus(401)))
      .get('/').set('Authorization', 'Bearer ' + token).expect(401)
    process.env.ALLOW_LEGACY_TOKENS = 'true'
    expect(verifyToken(token).userId).toBe('test')
  } finally { env.restore() }
})

it('pools SMTP connections and checks sender before use', async () => {
  const { SmtpMailProvider } = await import('../src/services/mailService.js')
  const mailer = (await import('nodemailer')).default
  const close = jest.fn()
  const create = jest.spyOn(mailer, 'createTransport').mockReturnValue({ close, sendMail: async () => {} } as never)
  const env = jest.replaceProperty(process, 'env', { ...process.env, SMTP_FROM: ' ' })
  try {
    const provider = new SmtpMailProvider()
    await expect(provider.sendReset('a', 'link')).rejects.toThrow('SMTP_FROM')
    process.env.SMTP_FROM = 'mail@example.org'
    await provider.sendReset('a', 'link')
    await provider.sendReset('b', 'link')
    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ pool: true, maxConnections: 5, socketTimeout: 15000, tls: { minVersion: 'TLSv1.2' } }))
    provider.close()
    expect(close).toHaveBeenCalledTimes(1)
  } finally { create.mockRestore(); env.restore() }
})

it('requires an independent production key for new MFA enrollment', async () => {
  const { independentMfaKey } = await import('../src/services/mfaService.js')
  const { config } = await import('../src/config/index.js')
  const env = jest.replaceProperty(process, 'env', { ...process.env, MFA_ENCRYPTION_KEY: config.jwt.secret })
  try {
    expect(independentMfaKey()).toBe(false)
    process.env.MFA_ENCRYPTION_KEY = 'x'.repeat(31)
    expect(independentMfaKey()).toBe(false)
    process.env.MFA_ENCRYPTION_KEY = 'y'.repeat(32)
    expect(independentMfaKey()).toBe(true)
  } finally { env.restore() }
})

it('resynchronizes local fallback counts after Redis recovers', async () => {
  const { redisCircuit } = await import('../src/services/ai/redisClient.js')
  const env = jest.replaceProperty(process, 'env', { ...process.env, REDIS_URL: 'redis://127.0.0.1', ENABLE_SHARED_REDIS: 'true', EXPECTED_REPLICAS: '2' })
  const execute = jest.spyOn(redisCircuit, 'execute')
    .mockResolvedValueOnce([1, 10, 100]).mockResolvedValueOnce([1, 1, 0]).mockRejectedValueOnce(Error('offline'))
  try {
    const budget = new TokenBudget(10, 100)
    await budget.acquire()
    await budget.acquire()
    await expect(budget.acquire()).resolves.toEqual(expect.any(String))
  } finally { env.restore(); execute.mockRestore() }
})
