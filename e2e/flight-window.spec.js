import { expect, test } from '@playwright/test'

test('桌面远景与窗框反向移动，离页释放，关闭动效立即复位', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const cabin = page.locator('.flight-window.is-developed')
  const photo = page.locator('.scene-aperture picture')
  await expect(cabin).toBeVisible()
  await page.mouse.move(1120, 240)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await photo.evaluate(el => parseFloat(getComputedStyle(el).translate) || 0)).toBe(0)
  await page.locator('.scene-aperture').evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.finish()))
  await expect(page.locator('.is-opening, .is-developing')).toHaveCount(0)
  const x = el => parseFloat(getComputedStyle(el).translate) || 0
  await page.mouse.move(1240, 280)
  await expect.poll(() => photo.evaluate(x), { timeout: 2500 }).toBeLessThan(-2)
  await expect.poll(() => cabin.evaluate(x)).toBeGreaterThan(1)
  await page.evaluate(() => document.body.classList.add('reduce-motion'))
  await expect(photo).toHaveCSS('translate', 'none')
  await expect(cabin).toHaveCSS('translate', 'none')
  await page.evaluate(() => document.body.classList.remove('reduce-motion'))
  await expect(cabin).toHaveCSS('animation-name', 'none', { timeout: 500 })
  await expect(photo.locator('img')).toHaveCSS('animation-name', 'none', { timeout: 500 })
  const plate = page.locator('.hull-frame img')
  await plate.scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, 160)
  await expect.poll(() => plate.evaluate(el => getComputedStyle(el).translate)).not.toBe('none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(plate).toHaveCSS('translate', 'none')
  await page.locator('.vessel-heading a').click()
  await expect(page).toHaveURL(/\/fleet$/)
  await expect(photo).toHaveCount(0)
})

test('航标响应键盘和鼠标，窄屏不启用视差，按下按钮有反馈', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const stop = page.locator('.flight-journey a').first()
  await stop.hover()
  await expect(stop.locator('.beacon')).toHaveCSS('scale', '1.1', { timeout: 2000 })
  await page.mouse.move(0, 0)
  await stop.focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('.flight-journey a:focus-visible .beacon')).toHaveCSS('scale', '1.1')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.mouse.move(width - 20, 160)
    await expect(page.locator('.scene-aperture picture')).toHaveCSS('translate', 'none')
    await expect(page.locator('.hull-frame img')).toHaveCSS('translate', 'none')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  const join = page.locator('.journal-cover__actions a').first()
  await join.hover()
  await page.mouse.down()
  await expect(join).toHaveCSS('scale', '0.97')
  await page.mouse.move(0, 0)
  await page.mouse.up()
})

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
