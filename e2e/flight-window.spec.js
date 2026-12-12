import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test(`舷窗拉远仅播一遍，首帧可加入，失败换景保留简报 · ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const cabin = page.locator('.hero-section .flight-window')
    const hero = page.locator('.hero-section')
    await page.goto('/')
    await expect(cabin).toHaveClass(/is-developed/)
    const camera = await cabin.evaluate(el => {
      const animation = el.getAnimations()[0]
      const { duration, iterations } = animation.effect.getTiming()
      animation.pause()
      animation.currentTime = 0
      return {
        duration,
        iterations,
        src: el.querySelector('image').getAttribute('href')
      }
    })
    expect(camera.duration).toBeLessThanOrEqual(3000)
    expect(camera.iterations).toBe(1)
    expect(camera.src).toContain(width === 390 ? 'deck-mobile.webp' : 'deck.webp')
    await hero.getByRole('link', { name: '申请加入' }).click({ trial: true })
    await cabin.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.finish()))
    await expect(cabin).toHaveCSS('opacity', '1')
    await page.route('**/images/voyage/port-*.webp', route => route.abort())
    await hero.getByRole('button', { name: '下一张场景' }).click()
    await expect(hero.locator('.scene-name')).toContainText('加载失败')
    await expect(cabin).toHaveCSS('opacity', '1')
    await hero.getByRole('button', { name: '上一张场景' }).click()
    await expect(hero.locator('.scene-name')).toContainText('机库暮光')
    await expect(cabin).toHaveCount(0)
    await hero.getByRole('link', { name: '看看舰队活动' }).click()
    await expect(page).toHaveURL(/\/projects$/)
    await page.goBack()
    await hero.locator('picture img').evaluate(img => img.decode())
    await expect(cabin).toHaveCount(0)
    await expect(hero.locator('picture img')).toHaveCSS('animation-name', 'none')
  })
}

test('减弱动态不下载第二张图，也无需等待才能加入', async ({ page }) => {
  const requests = []
  page.on('request', request => {
    if (request.url().includes('/images/flight-window/')) requests.push(request.url())
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const hero = page.locator('.hero-section')
  await hero.locator('picture img').evaluate(img => img.decode())
  await expect(hero.locator('.flight-window')).toHaveCount(0)
  await hero.getByRole('link', { name: '申请加入' }).click()
  await expect(page).toHaveURL(/\/join$/)
  expect(requests).toEqual([])
})
