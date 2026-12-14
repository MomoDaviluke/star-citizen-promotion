/**
 * @file 加入申请端到端测试
 * @description 验证申请表单的结构完整性与提交流程（TD-18 修复：
 *              以真实断言替代 formCount >= 0 恒真断言；
 *              API 通过 page.route mock，测试前端行为不依赖后端运行）
 */

import { test, expect } from '@playwright/test'

test.describe('加入申请页面结构', () => {
  test('申请表可编辑且不请求 Google Fonts', async ({ page }) => {
    const requests = []
    await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => {
      requests.push(route.request().url())
      return route.abort()
    })
    await page.goto('/join', { timeout: 8000 })
    await expect(page.locator('#join-email')).toBeEditable()
    await expect(page.locator('link[href*="fonts.googleapis.com"]')).toHaveCount(0)
    expect(requests).toEqual([])
  })

  test('应渲染完整申请表单与必填字段', async ({ page }) => {
    await page.goto('/join')
    await page.waitForLoadState('domcontentloaded')

    // 表单存在（原断言 formCount >= 0 恒真）
    const form = page.locator('form.join-form')
    await expect(form).toBeVisible()

    // 必填字段：姓名 + 邮箱（Join.vue required 属性）
    await expect(page.locator('#join-name')).toBeVisible()
    await expect(page.locator('#join-email')).toHaveAttribute('required', '')

    // 可选字段默认收起；展开后均能填写。
    await expect(page.locator('#join-discord')).toBeHidden()
    await page.locator('.optional-fields summary').click()
    await expect(page.locator('#join-discord')).toBeVisible()
    await expect(page.locator('#join-experience')).toBeVisible()
    await expect(page.locator('#join-reason')).toBeVisible()

    // 提交按钮
    await expect(page.locator('button.join-submit')).toBeVisible()
  })

  test('手机第一屏可见申请字段，并可直接查询进度', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/join')
    await expect(page.getByRole('heading', { name: '招募要求' })).toBeInViewport()
    await expect(page.locator('#join-name')).toBeInViewport()
    await expect(page.locator('#join-email')).toBeInViewport()
    await page.getByRole('link', { name: '查询进度' }).click()
    await expect(page).toHaveURL(/\/application-status$/)
    await expect(page.getByRole('heading', { name: '申请状态', exact: true })).toBeVisible()
  })

  test('未填写必填字段时 HTML5 校验应阻止提交', async ({ page }) => {
    await page.goto('/join')
    await page.waitForLoadState('domcontentloaded')

    // 直接点击提交（必填字段为空）
    await page.locator('button.join-submit').click()
    await page.waitForTimeout(500)

    // 仍停留在表单页，未出现成功面板
    await expect(page.locator('.success-panel')).toHaveCount(0)
    expect(page.url()).toContain('/join')
  })
})

test.describe('加入申请提交流程', () => {
  test('提交成功应展示申请已提交面板', async ({ page }) => {
    const posts = []
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith('/api/v1/applications'))
        posts.push(request.postDataJSON())
    })
    await page.route('**/api/v1/applications', route =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { id: 'f661c393-1f44-44ee-9321-d74a820580b0', status: 'pending', receipt: 'b'.repeat(64) } })
      })
    )

    await page.goto('/join')
    await page.waitForLoadState('domcontentloaded')

    await page.fill('#join-name', 'E2E 测试飞行员')
    await page.fill('#join-email', 'e2e-test@example.com')
    await page.locator('button.join-submit').click()

    // 成功面板出现并展示关键信息
    const successPanel = page.locator('.success-panel')
    await expect(successPanel).toBeVisible({ timeout: 10000 })
    await expect(successPanel).toContainText('申请已提交')
    await expect(successPanel.locator('.receipt-code')).toHaveText('b'.repeat(64))
    expect(page.url()).not.toContain('b'.repeat(64))
    expect(posts).toEqual([expect.objectContaining({ email: 'e2e-test@example.com' })])
  })

  test('后端拒绝时应展示错误消息且不出现成功面板', async ({ page }) => {
    await page.route('**/api/v1/applications', route =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, message: '邮箱已被使用' })
      })
    )

    await page.goto('/join')
    await page.waitForLoadState('domcontentloaded')

    await page.fill('#join-name', 'E2E 测试飞行员')
    await page.fill('#join-email', 'duplicate@example.com')
    await page.locator('button.join-submit').click()

    // 错误消息展示，无成功面板
    await expect(page.locator('.form-message--error')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('#join-email')).toHaveValue('duplicate@example.com')
    await expect(page.locator('.success-panel')).toHaveCount(0)
  })

  for (const failure of ['503', 'offline']) {
    test(`提交遇到 ${failure} 时保留输入`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.route('**/api/v1/applications', route =>
        failure === '503' ? route.fulfill({ status: 503, json: { success: false } }) : route.abort('internetdisconnected')
      )
      await page.goto('/join')
      await page.fill('#join-name', '测试飞行员')
      await page.fill('#join-email', 'retry@example.com')
      await page.locator('button.join-submit').click()
      await expect(page.locator('.form-message--error')).toBeVisible()
      await expect(page.locator('.success-panel')).toHaveCount(0)
      await expect(page.locator('#join-name')).toHaveValue('测试飞行员')
      await expect(page.locator('#join-email')).toHaveValue('retry@example.com')
    })
  }
})

for (const [width, reducedMotion] of [[375, 'reduce'], [1440, 'no-preference']]) {
  test('错误修正、失败重试、成功重填均有明确焦点 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await page.emulateMedia({ reducedMotion })
    let attempts = 0
    await page.route('**/api/**', route => route.fulfill({ status: 204, body: '' }))
    await page.route('**/api/v1/applications', route => {
      attempts++
      return attempts === 1
        ? route.fulfill({ status: 400, json: { success: false, message: '请确认输入信息' } })
        : route.fulfill({ status: 201, json: { success: true, data: { id: 'f661c393-1f44-44ee-9321-d74a820580b0', status: 'pending', receipt: 'b'.repeat(64) } } })
    })
    await page.goto('/join')
    const submit = page.locator('.join-submit')
    const name = page.locator('#join-name')
    const discord = page.locator('#join-discord')
    await name.fill('   ')
    await page.locator('#join-email').fill('pilot@example.com')
    await page.locator('.optional-fields summary').click()
    await discord.fill('pilot###')
    await page.locator('#join-reason').fill('想一起飞')
    await submit.click()
    await expect(name).toBeFocused()
    await expect(page.locator('#join-name-error')).toBeInViewport()
    await name.fill('新飞行员')
    await expect(name).toHaveAttribute('aria-invalid', 'false')
    await expect(page.locator('#join-name-error')).toHaveCount(0)
    await submit.click()
    await expect(discord).toBeFocused()
    expect(attempts).toBe(0)
    await discord.fill('pilot#1234')
    await submit.click()
    await expect(page.locator('.form-message--error')).toBeFocused()
    await expect(page.locator('#join-reason')).toHaveValue('想一起飞')
    await page.keyboard.press('Tab')
    await expect(submit).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('.success-panel')).toBeFocused()
    await expect(page.locator('.success-panel__title')).toBeInViewport()
    await expect(submit).toBeHidden()
    await page.getByRole('button', { name: '重新填写' }).click()
    await expect(name).toBeFocused()
    await expect(name).toHaveValue('')
    await expect(submit).toBeEnabled()
    expect(attempts).toBe(2)
  })
}

test.describe('申请状态页面', () => {
  test('应能加载申请状态页面', async ({ page }) => {
    await page.goto('/application-status')
    await page.waitForLoadState('domcontentloaded')

    await expect(page.getByRole('heading', { name: '申请状态', exact: true })).toBeVisible()
  })
})


test('异常回执不清稿，重试成功后私密回执只出现于当前页面', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const events = []
  const receipt = 'abcdef12'.repeat(8)
  const id = 'f661c393-1f44-44ee-9321-d74a820580b0'
  const replies = [
    { id, status: 'rejected', receipt },
    { id, status: 'pending' },
    { id, status: 'pending', receipt }
  ]
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { success: false } }))
  await page.route('**/api/v1/analytics', route => {
    events.push(route.request().postDataJSON())
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/v1/applications', route => route.fulfill({
    status: 201, json: { success: true, data: replies.shift() }
  }))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async () => { throw new Error('Permission denied') } }
    })
  })
  await page.goto('/join')
  await page.locator('#join-name').fill('回执测试')
  await page.locator('#join-email').fill('pilot@example.test')
  for (let n = 0; n < 2; n++) {
    await page.locator('.join-submit').click()
    await expect(page.locator('.form-message--error')).toBeFocused()
    await expect(page.locator('#join-name')).toHaveValue('回执测试')
    await expect(page.locator('.success-panel')).toHaveCount(0)
  }
  await page.locator('.join-submit').click()
  await expect(page.locator('.success-panel')).toBeFocused()
  await expect(page.locator('.success-panel__title')).toBeInViewport()
  await expect(page.locator('.receipt-code')).toHaveText(receipt)
  await page.getByRole('button', { name: '复制回执' }).click()
  await expect(page.locator('.copy-message')).toContainText('手动复制')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(receipt)
  expect(page.url()).not.toContain(receipt)
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage, history.state]))).not.toContain(receipt)
  await expect.poll(() => events.some(item => item.event === 'application_submit_success')).toBe(true)
  expect(JSON.stringify(events)).not.toContain(receipt)
  await page.reload()
  await expect(page.locator('.join-form')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(receipt)
})
