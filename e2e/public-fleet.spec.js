import { test, expect } from '@playwright/test'

test('后台舰船更新同步到首页、机库、详情与页面标题', async ({ page }) => {
  const data = [
    { id: '400i', name: '更新后的展舰', ship: 'Origin 400i', category: 'explore' },
    { id: 'new-ship', name: '新增支援舰', ship: 'Prototype', category: 'support', description: '来自后台的新档案' }
  ]
  await page.route('**/api/v1/fleet?*', route => route.fulfill({ json: { success: true, data } }))
  await page.goto('/')
  await expect(page.locator('#vessel-name')).toHaveText(data[0].name)
  await page.goto('/fleet')
  await expect(page.locator('.ship-card')).toHaveCount(2)
  await page.locator('[data-fleet-ship="new-ship"]').click()
  await expect(page.locator('#ship-name')).toHaveText(data[1].name)
  await expect(page.locator('.ship-description')).toContainText(data[1].description)
  await expect(page).toHaveTitle(/新增支援舰/)
})

test('API 中断时直达舰船档案仍有规格和图片', async ({ page }) => {
  await page.route('**/api/v1/fleet?*', route => route.abort())
  await page.goto('/fleet/arrow')
  await expect(page.locator('#ship-name')).toHaveText('Anvil Arrow')
  await expect(page.locator('.spec-item').first()).toBeVisible()
  await expect(page.locator('.ship-hero img')).toHaveAttribute('src', '/images/ships/arrow.webp')
})
