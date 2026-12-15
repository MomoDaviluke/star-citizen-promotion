/**
 * @file JWT 工具模块
 * @description 统一的 JWT 签发与验证，所有 JWT 操作必须通过此模块
 * @module server/utils/jwt
 */

import jwt from 'jsonwebtoken'
import { config } from '../config/index.js'

interface TokenPayload {
  userId: string
  tokenVersion: number
  sid?: string
  type?: 'access'
}

export function generateToken(payload: TokenPayload): string {
  return jwt.sign(payload, config.jwt.secret, {
    issuer: 'star-citizen-api',
    expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn']
  })
}

export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, config.jwt.secret, {
    issuer: 'star-citizen-api'
  })
  if (typeof decoded === 'string' || typeof decoded.userId !== 'string' || typeof decoded.tokenVersion !== 'number' ||
      (process.env.NODE_ENV === 'production' && process.env.ALLOW_LEGACY_TOKENS !== 'true' &&
        (decoded.type !== 'access' || typeof decoded.sid !== 'string' || !decoded.sid.trim())) ||
      (decoded.type !== undefined && decoded.type !== 'access') ||
      (decoded.sid !== undefined && (typeof decoded.sid !== 'string' || !decoded.sid))) {
    throw new Error('Invalid session claims')
  }
  return { userId: decoded.userId, tokenVersion: decoded.tokenVersion, ...(decoded.sid && { sid: decoded.sid }), ...(decoded.type && { type: decoded.type }) }
}

export function decodeToken(token: string): string | jwt.JwtPayload | null {
  return jwt.decode(token)
}
