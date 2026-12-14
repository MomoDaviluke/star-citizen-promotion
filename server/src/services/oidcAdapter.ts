import { createHash, randomBytes } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'

export interface OidcConfig {
  issuer?: string
  clientId?: string
  clientSecret?: string
  redirectUri?: string
}
export interface OidcClaims { issuer: string; sub: string; email?: string; name?: string }
interface Challenge { state: string; nonce: string; verifier: string }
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
  }) {}

  private async discover() {
    const { issuer, clientId, redirectUri } = this.options
    if (!issuer || !clientId || !redirectUri) throw new Error('OIDC disabled')
    const response = await fetch(https(issuer.replace(/\/$/, '') + '/.well-known/openid-configuration'), { redirect: 'error' })
    const doc = await response.json() as Record<string, string>
    if (!response.ok || doc.issuer !== issuer) throw new Error('OIDC issuer mismatch')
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
    return { url: url.href, state, nonce, verifier }
  }

  async callback(code: string, state: string, expected: Challenge) {
    if (!state || state !== expected.state || !expected.nonce) throw new Error('OIDC state mismatch')
    const { doc, issuer, clientId, redirectUri } = await this.discover()
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri,
      client_id: clientId, code_verifier: expected.verifier })
    if (this.options.clientSecret) body.set('client_secret', this.options.clientSecret)
    const response = await fetch(https(doc.token_endpoint), { method: 'POST', body, redirect: 'error' })
    if (!response.ok) throw new Error('OIDC exchange failed')
    const { id_token } = await response.json() as { id_token: string }
    const { payload } = await jwtVerify(id_token, createRemoteJWKSet(https(doc.jwks_uri)), {
      issuer, audience: clientId, algorithms: ['RS256', 'ES256'], requiredClaims: ['sub', 'exp', 'iat']
    })
    if (!payload.sub || payload.nonce !== expected.nonce ||
        ((payload.azp || (Array.isArray(payload.aud) && payload.aud.length > 1)) && payload.azp !== clientId)) {
      throw new Error('OIDC invalid claims')
    }
    return { issuer, sub: payload.sub, email: payload.email_verified === true && typeof payload.email === 'string' ? payload.email : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined }
  }
}
