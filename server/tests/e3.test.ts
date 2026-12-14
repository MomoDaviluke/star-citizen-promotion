import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import express from 'express'
import cookieParser from 'cookie-parser'
import request from 'supertest'
import { csrfOriginGuard } from '../src/middleware/csrfOriginGuard.js'
import { createMcpRouter } from '../src/routes/mcp.js'
import { jest } from '@jest/globals'

import { totp, encrypt, decrypt, base32, decode32 } from '../src/services/mfaService.js'
import { permissionsFor } from '../src/config/permissions.js'
import { loadSecretFiles } from '../src/config/environment.js'
import { StandardOidcAdapter } from '../src/services/oidcAdapter.js'
import { TokenBudget } from '../src/services/ai/tokenBudget.js'
import { csvCell } from '../src/routes/activityLogs.js'

it('RFC 6238 SHA1 vector and authenticated storage', () => {
  const raw = Buffer.from('12345678901234567890')
  const secret = base32(raw)
  expect(decode32(secret)).toEqual(raw)
  expect(totp(secret, 59000)).toBe('287082')
  const box = encrypt(secret)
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
  const env = { A_FILE: 'package.json', B_FILE: 'missing', B: 'override', A: undefined }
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
it.each(['=', '+', '-', '@', '\t', '\r'])('escapes formula %s', prefix => {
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
  process.env.MCP_API_KEYS = 'first,second'
  try {
    const app = express().use(express.json()).use(createMcpRouter({mcpServer: { handleRequest: async () => ({}) } as never}))
    const info = await request(app).get('/')
    expect(info.body.authRequired).toBe(true)
    expect(info.text).not.toContain('second')
    await request(app).post('/').send({}).expect(401)
    await request(app).post('/').set('Authorization','Bearer wrong').send({}).expect(401)
    await request(app).post('/').set('Authorization','Bearer second').send({}).expect(200)
  } finally {
    if (old === undefined) delete process.env.MCP_API_KEYS
    else process.env.MCP_API_KEYS = old
  }
})
it('uses PKCE, state and issuer checks', async () => {
  const issuer = 'https://id.invalid'
  const adapter = new StandardOidcAdapter({ issuer, clientId: 'web', redirectUri: 'https://app.invalid/cb' })
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token' }))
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
  const adapter = new StandardOidcAdapter({ issuer, clientId: 'app', redirectUri: 'https://app.invalid/cb' })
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
    return Response.json({ issuer, token_endpoint: issuer + '/token', jwks_uri: issuer + '/keys' })
  })
  try {
    await expect(adapter.callback('code', 'state', challenge)).resolves.toEqual({ issuer, sub: 'subject', name: 'test', email: undefined })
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
