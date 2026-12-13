import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 1440, height: 860 }, reducedMotion: 'no-preference' })

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }))
  await page.addInitScript(() => {
    window.sweeps = []
    window.waypoints = []
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!node.matches?.('.flight-sweep')) continue
        const tag = node.querySelector('.flight-sweep__tag')
        const targets = [...document.querySelectorAll('.route-scene h1, .ship-card:first-of-type')]
        const hits = targets.map(el => {
          const rect = el.getBoundingClientRect()
          const y = (rect.top + Math.min(rect.bottom, innerHeight)) / 2
          return el.contains(document.elementFromPoint(rect.left + rect.width / 2, y))
        })
        window.waypoints.push({
          label: tag?.innerText, visible: !!tag?.getClientRects().length,
          width: document.documentElement.scrollWidth, hits
        })
        window.sweeps.push([
          node.dataset.direction, getComputedStyle(node).pointerEvents,
          getComputedStyle(document.querySelector('.flight-page')).transform
        ])
      }
    }).observe(document, { childList: true, subtree: true })
  })
})

test('导航光轨滑移，光幕不接管页面与点击', async ({ page }) => {
  await page.goto('/')
  const frame = page.locator('.flight-page')
  const rail = page.locator('.site-header__rail')
  await expect(rail).toBeVisible()
  const x = (await rail.boundingBox()).x
  for (const [selector, direction, tone, code] of [
    ['#site-nav [href="/fleet"]', 'forward', 'steel', 'SHIP HANGAR'],
    ['.ship-card', 'depth', 'steel', 'VESSEL DOSSIER'],
    ['#site-nav [href="/about"]', 'backward', 'warm', 'FLEET ARCHIVE']
  ]) {
    await page.locator(selector).first().click()
    await expect(frame).toHaveAttribute('data-flight-direction', direction)
    await expect(frame).toHaveCSS('transform', 'none')
    await expect.poll(() => page.evaluate(() => window.sweeps.at(-1))).toEqual([direction, 'none', 'none'])
    await expect(rail).toHaveAttribute('data-tone', tone)
    const waypoint = await page.evaluate(() => window.waypoints.at(-1))
    expect(waypoint.visible).toBe(true)
    expect(waypoint.label).toContain(code)
    if (direction === 'forward') {
      expect(waypoint.hits.slice(0, 2)).toEqual([true, true])
      const card = page.locator('.ship-card').first()
      await card.focus()
      await expect(card).toBeFocused()
      await expect.poll(async () => (await rail.boundingBox()).x).toBeGreaterThan(x)
    }
    await expect(page.locator('.flight-sweep__tag')).toHaveCount(0)
  }
  await expect(page.locator('.flight-sweep')).toHaveCount(0)
})

const seam = (page, selector, name) => page.locator(selector).evaluate(
  (el, key) => el.style.getPropertyValue('--' + key + '-seam'), name
)

test('滚动揭幕与悬浮标尺双向联动', async ({ page }) => {
  await page.goto('/')
  const rail = page.locator('.chapter-rail')
  await expect(rail).toBeHidden()
  for (const [selector, name] of [['#featured-vessel', 'deck'], ['#enlist', 'enlist']]) {
    await expect.poll(() => seam(page, selector, name)).toBe('0')
    await page.locator(selector).evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
    await expect.poll(async () => Number(await seam(page, selector, name))).toBeGreaterThan(.5)
    await expect(rail).toBeVisible()
    await expect(rail.locator('[data-reading="true"]')).toHaveAttribute('href', selector)
  }
  await rail.locator('[href="#flight-launch"]').click()
  await expect(page).toHaveURL(/#flight-launch$/)
  await expect(rail).toBeHidden()
  await expect.poll(() => seam(page, '#featured-vessel', 'deck')).toBe('0')
})

test('系统减弱动态直接显示内容，无光幕和交界变量', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (const [selector, name] of [['.flight-journey', 'journey'], ['#featured-vessel', 'deck'], ['#enlist', 'enlist']]) {
    expect(await seam(page, selector, name)).toBe('')
  }
  await page.locator('#site-nav [href="/about"]').click()
  await expect(page.locator('.flight-page')).toHaveAttribute('data-flight-route', '/about')
  await expect(page.locator('h1').first()).toHaveCSS('opacity', '1')
  await expect(page.locator('.flight-sweep, .flight-sweep__tag')).toHaveCount(0)
  expect(await page.evaluate(() => window.sweeps)).toEqual([])
})

for (const width of [320, 390]) {
  test(`窄屏无横向溢出和桌面轨道 · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await page.locator('#featured-vessel').scrollIntoViewIfNeeded()
    await expect(page.locator('.chapter-rail')).toBeHidden()
    await expect(page.locator('.site-header__rail')).toBeHidden()
    expect(await seam(page, '#featured-vessel', 'deck')).toBe('')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.locator('.site-header__menu-btn').click()
    await page.locator('#site-nav [href="/fleet"]').click()
    await expect.poll(() => page.evaluate(() => window.waypoints.at(-1))).toMatchObject({ visible: false, width })
    await expect(page.locator('.flight-sweep')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

test('直接进入舰队页不把路由初始化当成切页', async ({ page }) => {
  await page.goto('/fleet')
  await expect(page.locator('.ship-card').first()).toBeVisible()
  expect(await page.evaluate(() => window.sweeps)).toEqual([])
})
