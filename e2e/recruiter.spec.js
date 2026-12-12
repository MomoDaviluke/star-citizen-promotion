/**
 * @file AI 招募官端到端测试
 * @description 覆盖「打开终端 → 会话初始化 → 对话 → 画像更新 → 快捷建议提交 → 申请表预填」完整链路
 *              后端 AI 端点以 page.route mock（与 apply.spec.js 同一无后端 E2E 方案）
 * @note 断言选择器基于真实 DOM 结构（preview 构建）
 */

import { test, expect } from '@playwright/test'

/** AI 招募官 mock 数据 */
const SESSION_BODY = JSON.stringify({ sessionId: 'e2e-session-1', welcome: '欢迎来到星际公民，我是 AI 指挥官' })
const SUGGEST_BODY = JSON.stringify({ suggestions: ['介绍一下舰队', '提交申请'] })
const CHAT_SSE_BODY = [
  'event: content',
  'data: {"content": "已记录你的偏好，稍后为你匹配舰队"}',
  '',
  'event: profile',
  'data: {"profile": {"playStyle":["pvp"],"timeCommit":"每晚 2 小时","shipPref":["Anvil Arrow"],"skillLevel":"veteran"},"turnCount":1}',
  '',
  'event: done',
  'data: {}',
  '',
  '',
].join('\n')

test.describe('AI 招募官完整链路', () => {
  test.beforeEach(async ({ page }) => {
    // 从源头禁用 Service Worker 注册：注册失败 → 不产生离线就绪 toast（右下角 fixed，
    // 会拦截招募官触发器的点击），且无需依赖 sw.js 的 URL 匹配
    await page.addInitScript(() => {
      if (navigator.serviceWorker) {
        navigator.serviceWorker.register = () => Promise.reject(new Error('SW disabled for E2E'))
      }
    })

    await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: '仅测试 AI 接口' } }))
    await page.route('**/api/v1/ai/recruiter/session', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: SESSION_BODY })
    )
    await page.route('**/api/v1/ai/recruiter/suggest', route => {
      expect(route.request().method()).toBe('POST')
      expect(route.request().postDataJSON()).toMatchObject({ sessionId: 'e2e-session-1' })
      return route.fulfill({ status: 200, contentType: 'application/json', body: SUGGEST_BODY })
    })
    await page.route('**/api/v1/ai/recruiter/chat', (route) =>
      route.fulfill({ status: 200, contentType: 'text/event-stream', body: CHAT_SSE_BODY })
    )
    // 埋点兜底：无后端时静默 204，避免影响主流程
    await page.route('**/api/v1/analytics', (route) =>
      route.fulfill({ status: 204, body: '' })
    )
  })

  test('移动终端保留足够的点按区和对话空间，键盘弹出不遮挡输入', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    const launch = page.locator('.recruiter-trigger')
    await launch.click()
    const dialog = page.getByRole('dialog', { name: 'AI 招募官终端' })
    await expect(dialog.locator('.suggestion-bubble').first()).toBeVisible()
    await expect(dialog).toHaveJSProperty('open', true)
    expect(await dialog.evaluate(el => el.matches(':modal') && el.contains(document.activeElement))).toBe(true)
    for (const [width, height] of [[320, 568], [768, 1024], [812, 375], [915, 412], [375, 812]]) {
      await page.setViewportSize({ width, height })
      await expect.poll(async () => (await dialog.boundingBox()).width).toBeLessThanOrEqual(width)
      await expect.poll(async () => (await dialog.locator('.chat-area').boundingBox()).height).toBeGreaterThan(120)
      for (const control of await dialog.locator('input, button').all()) {
        const rect = await control.boundingBox()
        expect(rect.width).toBeGreaterThanOrEqual(44)
        expect(rect.height).toBeGreaterThanOrEqual(44)
      }
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    }

    const input = dialog.locator('.chat-input')
    await input.focus()
    // 模拟键盘仅缩小 visualViewport，layout viewport 高度不变。
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, 'height', { value: 360, configurable: true })
      Object.defineProperty(window.visualViewport, 'offsetTop', { value: 12, configurable: true })
      window.visualViewport.dispatchEvent(new Event('resize'))
    })
    await expect.poll(async () => {
      const rect = await input.boundingBox()
      return rect.y + rect.height
    }).toBeLessThanOrEqual(372)
    await expect(input).toHaveCSS('font-size', '16px')
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, 'height', { value: 230, configurable: true })
      window.visualViewport.dispatchEvent(new Event('resize'))
    })
    await expect(dialog.locator('.quick-suggestions')).toBeHidden()
    await expect.poll(async () => (await dialog.locator('.chat-area').boundingBox()).height).toBeGreaterThan(70)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(launch).toBeFocused()
  })

  test('打开终端应初始化会话并渲染欢迎语', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    await page.locator('.recruiter-trigger').click()
    await expect(page.locator('.recruiter-terminal')).toBeVisible()

    // 会话初始化后展示 AI 欢迎语（首次 assistant 消息）
    await expect(page.locator('.chat-message--assistant').first()).toContainText('欢迎来到星际公民')

    // 快捷建议已加载
    await expect(page.locator('.suggestion-bubble', { hasText: '提交申请' })).toBeVisible()

    // 关闭终端后可再次打开
    await page.locator('button[aria-label="关闭终端"]').click()
    await expect(page.locator('.recruiter-terminal')).toBeHidden()
    await page.locator('.recruiter-trigger').click()
    await expect(page.locator('.recruiter-terminal')).toBeVisible()
  })

  test('完整对话后通过「提交申请」建议预填申请表', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // 打开终端
    await page.locator('.recruiter-trigger').click()
    await expect(page.locator('.recruiter-terminal')).toBeVisible()

    // 发送对话消息
    await page.locator('.chat-input').fill('我偏好 PVP 战斗')
    await page.locator('.send-btn').click()

    // 用户消息上屏
    await expect(page.locator('.chat-message--user').first()).toContainText('我偏好 PVP 战斗')

    // AI 流式回复上屏
    await expect(page.locator('.chat-message--assistant').last()).toContainText('已记录你的偏好')

    // 画像面板随 profile 事件更新（玩法偏好标签映射为中文）
    await expect(page.locator('.profile-panel')).toContainText('PVP 战斗')
    await expect(page.locator('.profile-panel')).toContainText('每晚 2 小时')

    // 点击「提交申请」快捷建议 → 跳转申请页并携带画像
    await page.locator('.suggestion-bubble', { hasText: '提交申请' }).click()
    await expect(page).toHaveURL(/\/join$/)

    // 申请表出现 AI 画像预填 banner
    await expect(page.locator('.ai-prefill-banner')).toBeVisible()
    // experience 文本域已写入画像摘要
    const experience = page.locator('#join-experience')
    await expect(experience).toHaveValue(/\[AI 招募官画像\]/)
    await expect(experience).toHaveValue(/玩法偏好:PVP 战斗/)
    await expect(experience).toHaveValue(/技能等级:老手/)
    await expect(experience).toHaveValue(/拥有舰船:Anvil Arrow/)
    await expect(experience).toBeVisible()
    await page.reload()
    await expect(page.locator('.ai-prefill-banner')).toHaveCount(0)
    await expect(page.locator('#join-experience')).toHaveValue('')
  })

  test('会话 503 和 SSE error 后保留原稿，恢复后可以直接重试', async ({ page }) => {
    let attempts = 0
    let chats = 0
    await page.route('**/api/v1/ai/recruiter/session', (route) =>
      ++attempts < 3 ? route.fulfill({ status: 503, json: { error: '服务未启用' } }) : route.fallback()
    )
    await page.route('**/api/v1/ai/recruiter/chat', (route) => {
      expect(route.request().postDataJSON()).toEqual({ message: '我想加入', sessionId: 'e2e-session-1' })
      return ++chats === 1
        ? route.fulfill({ contentType: 'text/event-stream', body: 'event: error\ndata: {"error":"回答中断"}\n\n' })
        : route.fallback()
    })
    await page.goto('/')
    await page.locator('.recruiter-trigger').click()
    const input = page.locator('.chat-input')
    const alert = page.locator('.error-bar')
    await expect(alert).toContainText('连接失败')
    await input.fill('我想加入')
    await input.press('Enter')
    await expect.poll(() => attempts).toBe(2)
    await expect(alert).toContainText('连接失败')
    await expect(input).toHaveValue('我想加入')
    expect(chats).toBe(0)
    await page.locator('.send-btn').click()
    await expect(alert).toContainText('回答中断')
    await expect(input).toHaveValue('我想加入')
    await input.press('Enter')
    await expect(page.locator('.chat-message--assistant').last()).toContainText('已记录你的偏好')
    await expect(input).toHaveValue('')
    await expect(alert).toBeHidden()
    expect(chats).toBe(2)
  })

  test('Agent 提前断流保留部分回答，重新发送不带入失败轮次', async ({ page }) => {
    let attempts = 0
    await page.route('**/api/v1/ai/agent/chat', (route) => {
      expect(route.request().postDataJSON()).toEqual({ message: '活动时间', history: [] })
      const body = ++attempts === 1
        ? 'event: token\ndata: {"content":"部分回答"}\n\n'
        : 'event: token\r\ndata: {"content":"完整回答"}\r\n\r\nevent: done\r\ndata: {}\r\n\r\n'
      return route.fulfill({ contentType: 'text/event-stream', body })
    })
    await page.goto('/')
    await page.locator('.recruiter-trigger').click()
    await page.getByRole('tab', { name: 'AGENT' }).click()
    const input = page.locator('.chat-input')
    await input.fill('活动时间')
    await input.press('Enter')
    await expect(page.locator('.error-bar')).toContainText('中断')
    await expect(page.locator('.chat-message--assistant').last()).toContainText('部分回答')
    await expect(input).toHaveValue('活动时间')
    await input.press('Enter')
    await expect(page.locator('.chat-message--assistant').last()).toContainText('完整回答')
    await expect(input).toHaveValue('')
  })

  test('普通快捷建议按对话消息发送，不跳转', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    await page.locator('.recruiter-trigger').click()
    await expect(page.locator('.recruiter-terminal')).toBeVisible()

    // 点击普通建议
    await page.locator('.suggestion-bubble', { hasText: '介绍一下舰队' }).click()

    // 作为用户消息进入对话流，且仍停留在首页（未跳转申请页）
    await expect(page.locator('.chat-message--user').first()).toContainText('介绍一下舰队')
    expect(page.url()).not.toContain('/join')
  })
})

for (const [width, height] of [[390, 760], [414, 896]]) {
  test('招募官行内入口不会截走首页航线或活动链接 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    let sessionCount = 0
    await page.route('**/api/**', route => {
      if (route.request().url().endsWith('/ai/recruiter/session')) sessionCount++
      return route.fulfill({ status: 503, json: { success: false } })
    })
    await page.goto('/')
    const link = width === 390
      ? page.getByRole('navigation', { name: '本页航线' }).getByRole('link', { name: '加入舰队' })
      : page.locator('.journal-activity__heading a').first()
    await expect(link).toBeVisible()
    const box = await link.boundingBox()
    // Hit the real target center, not a Playwright-selected alternative point.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page).toHaveURL(width === 390 ? /#enlist$/ : /\/projects$/)
    expect(sessionCount).toBe(0)
    await expect(page.locator('dialog[open]')).toHaveCount(0)
  })
}
