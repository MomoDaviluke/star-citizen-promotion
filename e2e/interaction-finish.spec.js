import { expect, test } from '@playwright/test'

for (const [width, reducedMotion] of [[390, 'reduce'], [1440, 'no-preference']]) {
  test(`homepage chapter links preserve history and mark the destination at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 })
    await page.emulateMedia({ reducedMotion })
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }))
    await page.goto('/')
    const journey = page.getByRole('navigation', { name: '本页航线' })
    const training = journey.getByRole('link', { name: '新人训练' })
    const fleet = journey.getByRole('link', { name: '舰船图鉴' })
    await training.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#crew-activities$/)
    await expect(training).toHaveAttribute('aria-current', 'location')
    await expect(page.locator('#crew-activities-heading')).toBeInViewport()
    const chart = page.locator('#crew-activities .journal-kicker b')
    await expect.poll(() => chart.evaluate(el => getComputedStyle(el, '::after').animationName))
      .toBe(reducedMotion === 'reduce' ? 'none' : 'journal-coordinate')
    await fleet.click()
    await expect(fleet).toHaveAttribute('aria-current', 'location')
    await expect(training).not.toHaveAttribute('aria-current', 'location')
    await page.goBack()
    await expect(training).toHaveAttribute('aria-current', 'location')
    await page.reload()
    await expect(training).toHaveAttribute('aria-current', 'location')
    await expect(page.locator('#crew-activities-heading')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })

  test(`fleet return restores the originating card and tab sequence at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await page.emulateMedia({ reducedMotion })
    await page.goto('/fleet')
    const filter = page.getByRole('button', { name: '探索', exact: true })
    await filter.click()
    await expect.poll(async () => page.locator('.ship-card').count())
      .toBe(Number(await page.locator('.filter-status__count').innerText()))
    const origin = page.locator('.ship-card').nth(1)
    const originSlug = await origin.getAttribute('data-fleet-ship')
    const entry = page.locator(`.ship-card[data-fleet-ship="${originSlug}"]`)
    await entry.scrollIntoViewIfNeeded()
    await entry.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp('/fleet/' + originSlug + '$'))
    await page.getByRole('button', { name: /返回舰队/ }).click()
    await expect(filter).toHaveAttribute('aria-pressed', 'true')
    await expect(entry).toBeFocused()
    await expect(entry).toBeInViewport()
    await expect(entry).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('Tab')
    await expect(entry).not.toBeFocused()
  })

  test(`application shows pending feedback and a confirmed result at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await page.emulateMedia({ reducedMotion })
    let release
    const responseReady = new Promise(resolve => { release = resolve })
    await page.route('**/api/v1/applications', async route => {
      await responseReady
      await route.fulfill({ status: 201, json: { success: true, data: { id: 'f661c393-1f44-44ee-9321-d74a820580b0', status: 'pending', receipt: 'b'.repeat(64) } } })
    })
    try {
      await page.goto('/join')
      await page.locator('.optional-fields summary').click()
      await expect(page.getByLabel(/游戏经验/)).toHaveAccessibleDescription('最多 500 个字符。')
      await page.getByLabel(/游戏经验/).fill('试飞记录')
      await expect(page.locator('.form-field-count').first()).toHaveText('4 / 500')
      await page.locator('#join-name').fill('测试飞行员')
      await page.locator('#join-email').fill('preview@example.test')
      await page.getByRole('button', { name: '提交申请', exact: true }).click()
      await expect(page.locator('.join-feedback-announcement')).toHaveText('正在提交申请，请稍候。')
      await expect(page.getByRole('button', { name: '正在提交申请' })).toBeDisabled()
      const signal = page.locator('.join-submit__signal')
      await expect(signal).toBeVisible()
      await expect(signal).toHaveCSS('animation-name', reducedMotion === 'reduce' ? 'none' : /join-signal/)
      release()
      await expect(page.getByRole('heading', { name: '申请已提交' })).toBeInViewport()
      await expect(page.locator('.success-panel')).toBeFocused()
      await expect(page.locator('.success-panel__check')).toHaveCSS(
        'animation-name', reducedMotion === 'reduce' ? 'none' : /join-confirm/
      )
    } finally {
      release()
    }
  })
}

