/**
 * @file 页面导航与响应式端到端测试
 * @description 覆盖所有公开页面的加载和移动端视口适配
 */

import { test, expect } from '@playwright/test'

const PUBLIC_PAGES = [
  { path: '/', name: '首页' },
  { path: '/about', name: '关于' },
  { path: '/members', name: '成员' },
  { path: '/projects', name: '项目' },
  { path: '/fleet', name: '舰队' },
  { path: '/application-status', name: '申请状态' },
  { path: '/calendar', name: '日历' },
  { path: '/contact', name: '联系' },
]

test.describe('公开页面加载', () => {
  for (const { path, name } of PUBLIC_PAGES) {
    test(`${name}页面 (${path}) 应正常加载`, async ({ page }) => {
      const response = await page.goto(path)
      expect(response?.ok()).toBeTruthy()

      await page.waitForLoadState('domcontentloaded')

      // A SPA can return 200 for its 404 screen, so assert routed content too.
      await expect(page.locator('main h1').first()).toBeVisible()
      await expect(page.locator('main .not-found')).toHaveCount(0)
    })

    test(`${name}页面 (${path}) 应无控制台错误`, async ({ page }) => {
      const errors = []
      page.on('pageerror', (error) => {
        errors.push(error.message)
      })

      await page.goto(path)
      await page.waitForLoadState('domcontentloaded')
      await page.waitForTimeout(1000)

      // 忽略已知的第三方脚本错误
      const realErrors = errors.filter(e => !e.includes('Third-party') && !e.includes('chrome-extension'))
      expect(realErrors).toHaveLength(0)
    })
  }
})

test.describe('导航功能', () => {
  test('应能通过导航链接在页面间切换', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    const menu = page.getByRole('button', { name: '打开导航菜单' })
    if (await menu.isVisible()) await menu.click()
    const navLinks = page.locator('.site-header nav a, .site-header header a')
    const count = await navLinks.count()
    expect(count).toBeGreaterThan(0)

    // 点击第一个非首页导航链接
    for (let i = 0; i < count; i++) {
      const href = await navLinks.nth(i).getAttribute('href')
      if (href && href !== '/' && href.startsWith('/') && !href.startsWith('//')) {
        await navLinks.nth(i).click()
        // 真实等待导航完成（替代脆弱的 waitForTimeout）
        await page.waitForURL(url => url.pathname === href, { timeout: 10000 })
        // 目标页应渲染真实内容
        await page.waitForLoadState('domcontentloaded')
        expect(page.url()).toContain(href)
        break
      }
    }
  })
})

test.describe('响应式布局', () => {
  test('移动导航只在展开后进入焦点顺序，Escape 后归还焦点', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: '主导航' })
    const menu = page.locator('button[aria-controls="site-nav"]')
    await expect(nav).toHaveCount(0)
    await menu.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(nav.getByRole('link', { name: '首页', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(nav).toHaveCount(0)
    await expect(menu).toBeFocused()
    await menu.click()
    await nav.getByRole('link', { name: '舰队', exact: true }).click()
    await expect(page).toHaveURL(/\/fleet$/)
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  // TD-18 修复：body 可见为恒真断言，改为无横向溢出 + 主内容渲染的真实断言
  test('移动端视口 (375px) 应正常显示首页且无横向溢出', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // 主内容真实渲染
    await expect(page.locator('.hero-section h1')).toBeVisible()

    const overflowed = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflowed).toBe(false)
  })

  test('平板视口 (768px) 应正常显示首页且无横向溢出', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    await expect(page.locator('.hero-section h1')).toBeVisible()

    const overflowed = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflowed).toBe(false)
  })

  test('桌面视口 (1440px) 应正常显示首页且无横向溢出', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    await expect(page.locator('.hero-section h1')).toBeVisible()

    const overflowed = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflowed).toBe(false)
  })
})

test.describe('触控导航', () => {
  test.use({ hasTouch: true })

  test('底部菜单便于单手操作，遮罩防误触，横竖屏与桌面切换无残留', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route('**/api/**', route => route.fulfill({ status: 204, body: '' }))
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    const menu = page.locator('button[aria-controls="site-nav"]')
    const nav = page.getByRole('navigation', { name: '主导航' })
    for (const [width, height] of [[375, 812], [768, 1024], [812, 375], [915, 412]]) {
      await page.setViewportSize({ width, height })
      await menu.tap()
      await expect(nav.getByRole('link')).toHaveCount(7)
      const box = await nav.boundingBox()
      expect(box.y).toBeGreaterThanOrEqual(62)
      expect(box.y + box.height).toBeGreaterThan(height - 48)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
      for (const action of await nav.locator('a,button').all()) {
        const rect = await action.boundingBox()
        expect(rect.height).toBeGreaterThanOrEqual(44)
        expect(rect.x).toBeGreaterThanOrEqual(0)
        expect(rect.x + rect.width).toBeLessThanOrEqual(width)
      }
      await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden')
      await nav.getByRole('button', { name: '收起导航' }).tap()
      await expect(menu).toBeFocused()
      await expect(nav).toBeHidden()
    }
    await page.setViewportSize({ width: 375, height: 812 })
    await menu.tap()
    await page.touchscreen.tap(100, 350)
    await expect(nav).toBeHidden()
    await expect(page).toHaveURL(/\/$/)
    await menu.tap()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(menu).toBeHidden()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('html')).not.toHaveCSS('overflow-y', 'hidden')
    await expect(nav.getByRole('link')).toHaveCount(7)
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(nav).toBeHidden()
  })
})

test.describe('404 处理', () => {
  test('不存在的页面应显示 404', async ({ page }) => {
    await page.goto('/non-existent-page-12345')
    await expect(page.locator('main .not-found__code')).toHaveText('ERROR 404')
    await expect(page.getByRole('heading', { name: 'SIGNAL LOST' })).toBeVisible()
  })
})

