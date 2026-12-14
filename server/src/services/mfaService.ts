import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { config } from '../config/index.js'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function base32(raw: Buffer) {
  let bits = 0, value = 0, result = ''
  for (const byte of raw) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) result += alphabet[(value >>> (bits -= 5)) & 31]
  }
  return result + (bits ? alphabet[(value << (5 - bits)) & 31] : '')
}

export function decode32(secret: string) {
  let bits = 0, value = 0
  const bytes = []
  for (const char of secret.toUpperCase().replace(/=+$/, '')) {
    const index = alphabet.indexOf(char)
    if (index < 0) throw new Error('Invalid base32')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) bytes.push((value >>> (bits -= 8)) & 255)
  }
  return Buffer.from(bytes)
}

export function totp(secret: string, time = Date.now()) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30000)))
  const mac = createHmac('sha1', decode32(secret)).update(counter).digest()
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0')
}

function key() {
  return Buffer.from(hkdfSync('sha256', process.env.MFA_ENCRYPTION_KEY || config.jwt.secret, '', 'stellar:mfa:v1', 32))
}
export function encrypt(secret: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64')
}
export function decrypt(value: string) {
  const data = Buffer.from(value, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12))
  cipher.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString()
}
export function validCode(box: string, code: unknown) {
  if (!box || typeof code !== 'string' || !/^\d{6}$/.test(code)) return false
  const secret = decrypt(box)
  const now = Date.now()
  return [-1, 0, 1].some(i => timingSafeEqual(Buffer.from(totp(secret, now + i * 30000)), Buffer.from(code)))
}
export function enrollment(id: string) {
  const secret = base32(randomBytes(20))
  return { secret, uri: 'otpauth://totp/StellarNexus:' + encodeURIComponent(id) + '?issuer=StellarNexus&secret=' + secret }
}
