import { expect, test } from '@playwright/test'

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`训练记录、职责链接及跨页名册 ${width}px`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL).origin
    const reads = []
    let failSecondPage = true
    const rows = Array.from({ length: 200 }, (_, i) => ({
      id: 'test-' + i, name: '模拟队员 ' + i, callsign: 'CREW-' + i, role: '后勤', status: 'active'
    }))
    const coach = { id:'test-coach', name:'模拟教员', callsign:'Night-G1', role:'训练官', status:'active', intro:'不应展示的私有说明' }
    await page.setViewportSize({ width, height })
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      if (!/^\/(?:api|ai)(?:\/|$)/.test(url.pathname)) return route.continue()
      if (req.method() === 'GET' && /\/members$/.test(url.pathname)) {
        const n = Number(url.searchParams.get('page'))
        reads.push({ number:n, active:url.searchParams.get('status'), limit:url.searchParams.get('limit') })
        if (n === 2 && failSecondPage) {
          failSecondPage = false
          return route.fulfill({ json:{ success:false, error:'模拟服务中断' } })
        }
        return route.fulfill({ json:{
          success:true, data:n === 1 ? rows : [coach],
          pagination:{ total:201, offset:(n - 1) * 200, limit:200, hasMore:n === 1 }
        } })
      }
      return route.fulfill({ json:{success:false,data:null} })
    })
    await page.goto('/')
    const entry=page.getByRole('link',{name:'看第 12 期训练记录'})
    await expect(entry).toHaveAttribute('href','/projects#training-12')
    await entry.evaluate(el => { el.scrollIntoView({behavior:'instant',block:'center'}); el.focus({preventScroll:true}) })
    const oldY = await page.evaluate(() => scrollY)
    await page.keyboard.press('Enter')
    const record = page.locator('#training-12')
    for (const visit of ['entry','history','reload']) {
      if (visit==='history') {
        await page.goBack(); await expect(page).toHaveURL(/\/$/)
        await expect(entry).toBeInViewport(); await expect.poll(()=>page.evaluate(y=>Math.abs(scrollY-y),oldY)).toBeLessThan(10)
        await page.goForward()
      }
      if (visit==='reload') await page.reload()
      await expect(record).toBeFocused()
      await expect(record).toBeInViewport()
      await expect(record.getByRole('heading')).toHaveText('新人训练营 #12')
      await expect.poll(()=>record.evaluate(el=>el.getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(10)
    }
    await record.getByRole('link',{ name:'找训练官' }).click()
    await expect(page.locator('#crew-directory-title')).toBeFocused()
    await expect(page.getByRole('button',{name:'训练官',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.crew-notice').filter({hasText:'当前页尚无'})).toBeVisible()
    await page.getByRole('button',{name:'加载更多成员'}).click()
    await expect(page.getByRole('alert').filter({hasText:'之前的结果还在'})).toBeVisible()
    await expect(page.locator('.crew-notice').filter({hasText:'已载入 200 位'})).toBeVisible()
    await page.getByRole('button',{name:'重新加载下一页'}).click()
    await expect(page.locator('.member-card')).toHaveCount(1)
    await expect(page.locator('.member-card')).toContainText('Night-G1')
    await expect(page.locator('.members-page')).not.toContainText('不应展示的私有说明')
    expect(reads.map(r=>r.number)).toEqual([1,2,2])
    expect(reads.every(r=>r.active==='active' && r.limit==='200')).toBe(true)
    await page.goto('/members?q=night-g1#crew-directory-title')
    const search = page.getByRole('searchbox',{name:'搜索成员'})
    await expect(search).toHaveValue('night-g1')
    await expect(page.locator('.members-empty')).toContainText('可继续查下一页')
    await page.getByRole('button',{name:'加载更多成员'}).click()
    await expect(page.locator('.member-card')).toHaveCount(1)
    await expect(page.locator('.member-card')).toContainText('模拟教员')
    await search.fill('private-unlisted')
    await expect(page.locator('.members-empty')).toContainText('未找到')
    await page.getByRole('button',{name:'清除筛选'}).click()
    await expect(search).toHaveValue('')
    await expect(page.locator('.member-card')).toHaveCount(201)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.goto('/projects#withdrawn')
    await expect(page.locator('#logs-heading')).toBeFocused()
    await expect(page.locator('#log-missing')).toContainText('已展示全部活动')
    await expect(page.locator('.project-card')).toHaveCount(8)
    await page.getByRole('button',{name:/规划中/}).click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.locator('.project-card')).toHaveCount(2)
  })
}
