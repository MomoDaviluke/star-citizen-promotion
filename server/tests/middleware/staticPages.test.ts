import express from 'express'
import request from 'supertest'
import { afterAll, describe, expect, it } from '@jest/globals'
import { mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { staticPages } from '../../src/middleware/staticPages.js'

describe('direct-server route heads', () => {
  const root = mkdtempSync(join(tmpdir(), 'stellar-heads-'))
  const legacy = express()
  writeFileSync(join(root, 'index.html'), 'homepage')
  legacy.use(staticPages(root))
  mkdirSync(join(root, 'join'))
  writeFileSync(join(root, 'join', 'index.html'), 'join head')
  writeFileSync(join(root, '404.html'), 'not found head')
  const app = express()
  app.use(staticPages(root))
  app.use((_req, res) => res.status(404).json({ success: false }))

  afterAll(() => {
    for (const file of ['join/index.html', '404.html', 'index.html']) unlinkSync(join(root, file))
    rmdirSync(join(root, 'join'))
    rmdirSync(root)
  })

  it.each(['/', '/join', '/join/'])('no redirect for %s', async path => {
    const result = await request(app).get(path)
    expect(result.status).toBe(200)
    expect(result.text).toBe(path === '/' ? 'homepage' : 'join head')
  })

  it('serves 404.html with HTTP 404, not a successful home page', async () => {
    const result = await request(app).get('/not-a-page')
    expect(result.status).toBe(404)
    expect(result.text).toBe('not found head')
  })

  it.each(['/api/v1/unknown', '/health/bad'])('does not override %s', async path => {
    const result = await request(app).get(path)
    expect(result.status).toBe(404)
    expect(result.body).toEqual({ success: false })
  })

  it('legacy bundle without generated heads retains SPA fallback', async () => {
    const result = await request(legacy).get('/legacy-view')
    expect(result.status).toBe(200)
    expect(result.text).toBe('homepage')
  })
})
