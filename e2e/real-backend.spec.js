/**
 * @file 真实后端链路端到端测试
 * @description 不做页面 route mock，直接经前端同源 /api 代理验证「浏览器 → 真实后端」
 *              的公开读接口往返。CI 中由 e2e job 先起真实后端（MySQL + migrate + backend）
 *              并注入 E2E_BACKEND_URL=http://127.0.0.1:3001，此 spec 即为真实发布门禁。
 *              本地未启动真实后端时自动 skip（不误报失败，保持其余 UI 冒烟可用）。
 */

import { test, expect } from '@playwright/test'

// 公开只读端点（后端 /api/v1 收口后均可匿名访问）
const PUBLIC_ENDPOINTS = ['/api/v1/stats', '/api/v1/events', '/api/v1/fleet']

/**
 * 探测真实后端是否可达（经 vite preview 的同源 /api 代理）。
 * 后端未启动时代理返回 5xx 或请求抛错 → 返回 false。
 */
async function isBackendUp(page) {
  try {
    const res = await page.request.get(PUBLIC_ENDPOINTS[0])
    if (!res.ok()) return false
    const json = await res.json()
    return json.success === true
  } catch {
    return false
  }
}

test.describe('真实后端往返（非 mock）', () => {
  test('公开读接口 stats / events / fleet 真实往返', async ({ page }) => {
    if (!process.env.CI && !(await isBackendUp(page))) {
      test.skip()
      return
    }

    for (const endpoint of PUBLIC_ENDPOINTS) {
      const res = await page.request.get(endpoint)
      expect(res.ok(), `${endpoint} 应返回 2xx`).toBeTruthy()
      const json = await res.json()
      expect(json.success, `${endpoint} 应返回 success: true`).toBe(true)
    }
  })

  test('隔离数据库中提交后可凭私密回执查询进度', async ({ page }) => {
    test.skip(process.env.E2E_WRITE_TEST_DB !== 'true', '仅允许写入隔离测试库')
    const backend = new URL(process.env.E2E_BACKEND_URL || 'http://127.0.0.1:3001')
    expect(['127.0.0.1', 'localhost', '[::1]']).toContain(backend.hostname)
    expect(process.env.DB_NAME).toBe('test_db')
    const email = `join-${crypto.randomUUID()}@example.com`
    await page.goto('/join')
    await page.fill('#join-name', '测试飞行员')
    await page.fill('#join-email', email)
    const submitted = page.waitForResponse('**/api/v1/applications')
    await page.locator('button.join-submit').click()
    const response = await submitted
    expect(response.status()).toBe(201)
    await expect(page.locator('.success-panel')).toBeVisible()
    expect(response.headers()['cache-control']).toContain('no-store')
    const { data: { receipt } } = await response.json()
    expect(receipt).toMatch(/^[0-9a-f]{64}$/)
    await expect(page.locator('.success-panel')).toContainText(receipt)
    await page.getByRole('link', { name: '凭回执查进度' }).click()
    await page.locator('#lookup-receipt').fill(receipt)
    const statusResponse = page.waitForResponse(response => response.url().endsWith('/api/v1/applications/status') && response.request().method() === 'POST')
    await page.getByRole('button', { name: '查询状态' }).click()
    const lookup = await statusResponse
    await expect(page.getByText('审核中', { exact: true })).toBeVisible()
    expect(lookup.status()).toBe(200)
    expect(lookup.headers()['cache-control']).toContain('no-store')
    const result = await lookup.json()
    expect(result).toMatchObject({ success: true, data: { status: 'pending' } })
    expect(Object.keys(result.data).sort()).toEqual(['created_at', 'status'])
    expect(page.url()).not.toContain(receipt)
  })
})
