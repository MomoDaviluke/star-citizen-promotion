import { test, expect } from '@playwright/test'

test.describe('第四舰队航行志', () => {
  for (const [name, viewport, reducedMotion] of [
    ['桌面', { width: 1440, height: 900 }, 'no-preference'],
    ['手机', { width: 390, height: 844 }, 'no-preference'],
    ['窄屏手机', { width: 375, height: 667 }, 'reduce'],
    ['手机静态', { width: 390, height: 844 }, 'reduce']
  ]) {
    test(name + '的配图响应式适配，操作区与正文不重叠，入口在首屏', async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.emulateMedia({ reducedMotion })
      await page.goto('/')
      const hero = page.getByRole('region', { name: /下一次出航/ })
      const art = hero.locator('picture img')
      await art.evaluate(img => img.decode())
      const src = await art.evaluate(img => new URL(img.currentSrc).pathname)
      expect(src).toMatch(viewport.width < 761 ? /expedition-mobile/ : /expedition-(1920|1056)/)
      const copy = await hero.locator('.journal-cover__copy').boundingBox(),
        controls = await hero.locator('figcaption').boundingBox()
      expect(copy.y + copy.height).toBeLessThanOrEqual(controls.y + 1)
      if (viewport.width < 761) {
        const intro = await hero.locator('.journal-cover__intro').boundingBox()
        const photo = await hero.locator('picture').boundingBox()
        expect(intro.y).toBeGreaterThanOrEqual(photo.y + photo.height * 0.65)
      }
      await expect(hero.getByRole('heading')).toBeInViewport()
      await expect(hero.getByRole('link', { name: '申请加入' })).toBeInViewport()
      await expect(hero.getByRole('link', { name: '看看舰队活动' })).toBeInViewport()
      await expect(hero.locator('video,canvas')).toHaveCount(0)
      if (reducedMotion === 'reduce') await expect(art).toHaveCSS('animation-name', 'none')
      else {
        const timing = await art.evaluate(img => img.getAnimations()[0]?.effect.getTiming())
        expect(timing?.duration).toBeGreaterThan(1000)
        expect(timing?.duration).toBeLessThanOrEqual(5000)
        expect(timing?.iterations).toBe(1)
      }
      const next = hero.getByRole('button', { name: '下一张场景' })
      await next.click({ trial: true })
      await next.focus()
      await page.keyboard.press('Enter')
      await expect(next).toBeFocused()
      await expect(hero.locator('figcaption')).toContainText('港区远眺')
      await art.evaluate(img => img.decode())
      expect(await art.evaluate(img => img.currentSrc)).toMatch(/port-/)
      await hero.getByRole('button', { name: '上一张场景' }).click()
      await expect(hero.locator('figcaption')).toContainText('轨道晨曦')
      if (reducedMotion === 'reduce') await expect(art).toHaveCSS('animation-name', 'none')
      const activity = page.getByRole('region', { name: '一起飞，都做些什么？' })
      await activity.scrollIntoViewIfNeeded()
      await expect(activity.getByRole('heading', { name: '新人训练营 #12' })).toBeVisible()
      await expect(activity).toContainText('非活动实拍')
      expect(
        await page.locator('.home').evaluate(el => [...el.children].slice(0, 3).map(x => x.id))
      ).toEqual(['', 'crew-activities', 'featured-vessel'])
      const exhibit = page.getByRole('region', { name: 'Origin 400i' })
      await exhibit.scrollIntoViewIfNeeded()
      await expect(exhibit).toContainText('36.0 m')
      await expect(exhibit.getByRole('img')).toHaveCSS('object-fit', 'contain')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      )
    })
  }
  test('主入口能申请，再次从首页可查询已有申请', async ({ page }) => {
    await page.goto('/')
    await page.locator('.hero-section').getByRole('link', { name: '申请加入' }).click()
    await expect(page).toHaveURL(/\/join$/)
    await expect(page.locator('#join-email')).toBeVisible()
    await page.goto('/')
    await page.getByRole('link', { name: '查询申请进度' }).click()
    await expect(page.getByLabel('申请回执')).toBeVisible()
  })
  test('键盘进入真实活动页，能找到首页选读的同一条训练记录', async ({ page }) => {
    await page.goto('/')
    const entry = page.locator('.hero-section').getByRole('link', { name: '看看舰队活动' })
    await expect(page.locator('.journal-activity__copy')).toContainText('基础飞行与战术')
    await entry.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/projects$/)
    const card = page
      .locator('.project-card')
      .filter({ has: page.getByRole('heading', { name: '新人训练营 #12' }) })
    await expect(card).toContainText('基础飞行与战术')
  })
  test('舰档进入 400i 详情，可返回原首页；资料导航可用', async ({ page }) => {
    await page.goto('/')
    const exhibit = page.locator('#featured-vessel')
    await exhibit.getByRole('link', { name: /400i 舰船档案/ }).click()
    await expect(page).toHaveURL(/\/fleet\/400i$/)
    await expect(page.getByRole('heading', { name: /Origin 400i/i, level: 1 })).toBeVisible()
    await page.goBack()
    for (const path of ['/members', '/calendar'])
      await expect(
        page.getByRole('navigation', { name: '舰队行动入口' }).locator('a[href="' + path + '"]')
      ).toBeVisible()
    await page.locator('.atlas-fold > summary').click()
    await expect(page.locator('.worlds-section figcaption')).toContainText('NASA / JPL-Caltech')
  })
  test('统计中断时不显示兜底人数或假战绩', async ({ page }) => {
    await page.route('**/api/v1/stats', r =>
      r.fulfill({ status: 503, json: { error: 'unavailable' } })
    )
    const stats = page.waitForResponse('**/api/v1/stats')
    await page.goto('/')
    const response = await stats
    expect(response.status()).toBe(503)
    await response.finished()
    await expect(page.locator('.journal-cover h1')).toBeVisible()
    await expect(page.locator('.key-number')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '新人训练营 #12' })).toBeVisible()
  })
  test('主要导航和页脚不丢失', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: '主导航' })
    for (const path of ['/about', '/fleet', '/members', '/join'])
      await expect(nav.locator('a[href="' + path + '"]')).toHaveCount(1)
    await expect(page.locator('.site-footer nav a')).not.toHaveCount(0)
  })
})
test.describe('JavaScript 关闭时', () => {
  test.use({ javaScriptEnabled: false })
  test('也显示新封面和限制说明', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('noscript main h1')).toContainText('下一次出航')
    await expect(page.locator('.journal-static img')).toBeVisible()
    await expect(page.locator('.journal-static')).toContainText('启用 JavaScript')
  })
})
