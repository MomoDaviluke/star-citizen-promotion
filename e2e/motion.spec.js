import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test(`换景保留当前照片与键盘焦点，减弱动态不重播镜头 · ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    const gallery = page.locator('.journal-photo')
    const next = gallery.getByRole('button', { name: '下一张场景' })
    const photo = gallery.locator('picture:not([aria-hidden]) img')
    await photo.evaluate(img => img.decode())
    const box = await gallery.locator('picture').boundingBox()
    // Capture actual animation starts rather than trying to sample a short fade on a busy runner.
    await gallery.evaluate(el => {
      window.sceneChanges = []
      el.addEventListener('animationstart', event => {
        if (!event.target.matches('picture')) return
        window.sceneChanges.push({
          decoded: [...el.querySelectorAll('picture img')].filter(
            img => img.complete && img.naturalWidth
          ).length,
          accessible: el.querySelectorAll('picture:not([aria-hidden])').length
        })
      })
    })
    await next.focus()
    await page.keyboard.press('Enter')
    await expect(gallery.locator('figcaption')).toContainText('港区远眺')
    await expect(next).toBeFocused()
    await expect(gallery.locator('picture')).toHaveCount(1)
    await expect(photo).toHaveCSS('animation-name', 'none')
    expect(await gallery.locator('picture').boundingBox()).toEqual(box)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.keyboard.press('Enter')
    await expect(gallery.locator('figcaption')).toContainText('机库暮光')
    expect(await gallery.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0)
    expect(await page.evaluate(() => window.sceneChanges)).toEqual([{ decoded: 2, accessible: 1 }])
  })
}

test('未加载完成的换景不能阻塞导航或覆盖后续选择', async ({ page }) => {
  await page.goto('/')
  const gallery = page.locator('.journal-photo')
  const next = gallery.getByRole('button', { name: '下一张场景' })
  let release
  const gate = new Promise(resolve => {
    release = resolve
  })
  await page.route('**/images/voyage/port-*.webp', async route => {
    await gate
    await route.continue()
  })
  try {
    const request = page.waitForRequest('**/images/voyage/port-*.webp')
    await next.click()
    await request
    await expect(gallery.locator('[aria-live]')).toContainText('轨道晨曦')
    await expect(gallery.locator('picture:not([aria-hidden]) img')).toBeVisible()
    await next.click()
    await expect(gallery.locator('figcaption')).toContainText('机库暮光')
    await gallery.getByRole('button', { name: '上一张场景' }).click()
    await page.locator('.hero-section').getByRole('link', { name: '看看舰队活动' }).click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('.flight-page')).toHaveCSS('transform', 'none')
  } finally {
    release()
  }
  await page.goBack()
  await expect(gallery.locator('figcaption')).toContainText('轨道晨曦')
})
