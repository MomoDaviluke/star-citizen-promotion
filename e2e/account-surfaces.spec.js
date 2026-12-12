import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test(`账户和申请页面保留主标题、表单顺序与可见焦点（${width}px）`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    let signedIn = false
    await page.route('**/api/v1/auth/me', route => route.fulfill(signedIn
      ? { json: { success: true, data: { id: 'local', username: 'pilot', email: 'pilot@example.test', role: 'member' } } }
      : { status: 401, json: { success: false } }))

    for (const [path, title, first, second] of [
      ['/login', '登录', '#email', '#password'],
      ['/register', '创建账户', '#username', '#email'],
      ['/application-status', '申请状态', '#lookup-receipt', 'button[type=submit]'],
      ['/profile', '个人中心', '#profile-username', '#profile-avatar']
    ]) {
      signedIn = path === '/profile'
      await page.goto(path)
      const main = page.getByRole('main')
      await expect(main.locator('h1')).toHaveCount(1)
      await expect(main.locator('h1')).toHaveText(title)
      await expect(main.getByRole('form').first()).toBeVisible()
      const entry = main.locator(first)
      await expect(entry).toBeInViewport()
      await entry.focus()
      await page.keyboard.press('Tab')
      await expect(main.locator(second)).toBeFocused()
      await expect(main.locator(second)).toHaveCSS('outline-style', 'solid')
      expect(await main.locator('input, button, a').evaluateAll(nodes =>
        nodes.every(node => node.getBoundingClientRect().height >= 44)
      )).toBe(true)
      expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    }
  })
}

test('申请查询保留回执并支持键盘重试，只展示状态与提交时间', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ status: 401, json: { success: false } }))
  let waiting = true
  const receipt = 'a'.repeat(64)
  await page.route('**/api/v1/applications/status', route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ receipt })
    expect(route.request().url()).not.toContain(receipt)
    return route.fulfill(waiting
    ? { status: 503, json: { success: false } }
    : { json: { success: true, data: { status: 'pending', created_at: '2026-11-10T12:00:00Z', reason: 'HIDDEN_NOTE' } } })
  })
  await page.goto('/application-status')
  const field = page.getByLabel('申请回执')
  await field.fill(receipt)
  await field.press('Enter')
  await expect(page.getByRole('alert')).toContainText('重试')
  await expect(field).toHaveValue(receipt)
  waiting = false
  await field.press('Enter')
  await expect(page.getByText('审核中', { exact: true })).toBeVisible()
  await expect(page.locator('time')).toContainText('2026')
  await expect(page.getByRole('main')).not.toContainText('HIDDEN_NOTE')
})
