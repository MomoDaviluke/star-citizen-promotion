import { createHash, randomBytes } from 'node:crypto'
import { createLocalJWKSet, jwtVerify } from 'jose'

export interface OidcConfig {
  allowedHosts?: string[]
  issuer?: string
  clientId?: string
  clientSecret?: string
  redirectUri?: string
}
export interface OidcClaims { issuer: string; sub: string; email?: string; name?: string }
export interface Challenge { state: string; nonce: string; verifier: string }
export interface OidcChallengeStore {
  save(challenge: Challenge): void | Promise<void>
  consume(state: string): Challenge | undefined | Promise<Challenge | undefined>
}
export class InMemoryOidcChallengeStore implements OidcChallengeStore {
  private entries = new Map<string, { challenge: Challenge; expires: number }>()
  constructor(private ttl = 300_000) {}
  save(challenge: Challenge) {
    const now = Date.now()
    for (const [state, entry] of this.entries) {
      if (entry.expires > now) break
      this.entries.delete(state)
    }
    this.entries.set(challenge.state, { challenge: { ...challenge }, expires: now + this.ttl })
  }
  consume(state: string) {
    const entry = this.entries.get(state)
    this.entries.delete(state)
    return entry && entry.expires > Date.now() ? entry.challenge : undefined
  }
}

async function fetchJson(url: URL, options: RequestInit = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(5000), redirect: 'error' })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error('OIDC request failed')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 65536) {
      await reader.cancel()
      throw new Error('OIDC response size exceeded')
    }
    chunks.push(value)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export interface OidcAdapter {
  authorize(): Promise<Challenge & { url: string }>
  callback(code: string, state: string, expected: Challenge): Promise<OidcClaims>
}
const random = () => randomBytes(32).toString('base64url')
function https(url: string) {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:') throw new Error('OIDC requires HTTPS')
  return parsed
}
export class StandardOidcAdapter implements OidcAdapter {
  constructor(private options: OidcConfig = {
    issuer: process.env.OIDC_ISSUER_URL, clientId: process.env.OIDC_CLIENT_ID,
    clientSecret: process.env.OIDC_CLIENT_SECRET, redirectUri: process.env.OIDC_REDIRECT_URI
  }, private store: OidcChallengeStore = new InMemoryOidcChallengeStore()) {}

  private async discover() {
    const { issuer, clientId, redirectUri } = this.options
    if (!issuer || !clientId || !redirectUri) throw new Error('OIDC disabled')
    const doc = await fetchJson(https(issuer.replace(/\/$/, '') + '/.well-known/openid-configuration')) as Record<string, string>
    if (doc.issuer !== issuer) throw new Error('OIDC issuer mismatch')
    for (const key of ['authorization_endpoint', 'token_endpoint', 'jwks_uri']) {
      const endpoint = https(doc[key])
      if (endpoint.origin !== https(issuer).origin && !this.options.allowedHosts?.includes(endpoint.host)) {
        throw new Error('OIDC endpoint origin mismatch')
      }
    }
    return { doc, issuer, clientId, redirectUri }
  }

  // Store the challenge server-side and consume it once on callback.
  async authorize() {
    const { doc, clientId, redirectUri } = await this.discover()
    const state = random(), nonce = random(), verifier = random()
    const url = https(doc.authorization_endpoint)
    const params = { response_type: 'code', scope: 'openid email profile', client_id: clientId,
      redirect_uri: redirectUri, state, nonce, code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url') }
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
    await this.store.save({ state, nonce, verifier })
    return { url: url.href, state, nonce, verifier }
  }

  async callback(code: string, state: string, challenge: Challenge) {
    if (!state || state !== challenge.state) throw new Error('OIDC state mismatch')
    const expected = await this.store.consume(state)
    if (!expected || expected.nonce !== challenge.nonce || expected.verifier !== challenge.verifier) throw new Error('OIDC state mismatch')
    const { doc, issuer, clientId, redirectUri } = await this.discover()
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri,
      client_id: clientId, code_verifier: expected.verifier })
    if (this.options.clientSecret) body.set('client_secret', this.options.clientSecret)
    const { id_token } = await fetchJson(https(doc.token_endpoint), { method: 'POST', body })
    const keys = createLocalJWKSet(await fetchJson(https(doc.jwks_uri)))
    const { payload } = await jwtVerify(id_token, keys, {
      clockTolerance: 30, issuer, audience: clientId, algorithms: ['RS256', 'ES256'], requiredClaims: ['sub', 'exp', 'iat']
    })
    if (!payload.sub || payload.nonce !== expected.nonce ||
        ((payload.azp || (Array.isArray(payload.aud) && payload.aud.length > 1)) && payload.azp !== clientId)) {
      throw new Error('OIDC invalid claims')
    }
    return { issuer, sub: payload.sub, email: payload.email_verified === true && typeof payload.email === 'string' ? payload.email : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined }
  }
}
