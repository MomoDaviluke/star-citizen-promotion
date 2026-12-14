import { test, expect } from '@playwright/test'

test('忘记密码、一次性链接和设备退出', async ({ page }) => {
  let signedIn = false
  let revoked = false
  const token = 'c'.repeat(64)
  await page.route('**/api/v1/auth/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname.split('/auth/')[1]
    const ok = data => route.fulfill({ json: { success: true, data } })
    if (path === 'me' && signedIn) return ok({ id: '1', username: 'tester', role: 'member' })
    if (path === 'password-reset' && req.postDataJSON().email === 'tester@example.org') return ok({})
    if (path === 'password-reset/' + token && req.postDataJSON().password === 'NewPass123') return ok({})
    if (path === 'sessions/b' && req.method() === 'DELETE') {
      revoked = true
      return ok({})
    }
    if (path === 'sessions') return ok([{ id: 'a', isCurrent: true }, ...revoked ? [] : [{ id: 'b', userAgentSummary: 'Firefox' }]])
    return route.fulfill({ status: 401, json: { success: false } })
  })
  await page.goto('/login')
  await page.getByText('忘记密码？').click()
  await page.getByLabel('注册邮箱').fill('tester@example.org')
  await page.getByRole('button', { name: '发送重置邮件' }).click()
  await expect(page.getByRole('main')).toContainText('15 分钟')
  await page.goto('/reset-password?token=' + token)
  await expect(page).toHaveURL(/\/reset-password$/)
  await page.getByLabel('新密码').fill('NewPass123')
  await page.getByRole('button', { name: '保存新密码' }).click()
  await expect(page.getByRole('main')).toContainText('密码已更新')
  signedIn = true
  await page.goto('/profile')
  await expect(page.getByText('当前设备')).toBeVisible()
  await page.getByRole('button', { name: '退出该设备' }).click()
  await expect(page.getByText('Firefox')).toHaveCount(0)
  expect(revoked).toBe(true)
})
