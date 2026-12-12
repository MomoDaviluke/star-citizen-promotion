import { expect, test } from '@playwright/test'

const scenes = [
  { route: '/members', heading: '飞行员档案', mobile: 'training-small.webp', desktop: 'training.webp' },
  { route: '/join', heading: '加入我们', mobile: 'briefing-640.webp', desktop: 'briefing-1280.webp' },
]

for (const width of [390, 1440]) {
  test(`成员与加入的场景在 ${width}px 真正加载，加入入口可聚焦`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.route('**/api/v1/**', route => route.fulfill({ status: 503, json: { message: '测试未连接服务端' } }))
    const colors = []
    for (const { route, heading, mobile, desktop } of scenes) {
      await page.goto(route)
      const banner = page.getByRole('region', { name: heading })
      await expect(banner.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      const photo = banner.locator('picture img')
      const expectedFile = width < 701 ? mobile : desktop
      await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0 ? new URL(img.currentSrc).pathname.split('/').at(-1) : '')).toBe(expectedFile)
      const pageSurface = page.locator(route === '/members' ? '.members-page' : '.join-page')
      colors.push(await pageSurface.evaluate(el => getComputedStyle(el).backgroundColor))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    expect(colors[0]).not.toBe(colors[1])
    const jump = page.getByRole('link', { name: '开始填写' })
    await jump.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#join-application$/)
    await expect(page.getByLabel('游戏名')).toBeInViewport()
  })
}
