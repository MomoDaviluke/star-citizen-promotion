/**
 * @file useAiRecruiter composable 测试
 * @description 覆盖 SSE 会话初始化、流式消息解析、画像同步、错误处理、重置
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { trackEvent } from '@/services/analyticsService'

vi.mock('@/services/analyticsService', () => ({ trackEvent: vi.fn() }))
import { mount, flushPromises } from '@vue/test-utils'
import { useAiRecruiter } from '@/composables/useAiRecruiter'

/** 宿主组件：让 composable 在真实 setup() 上下文运行（注册 onUnmounted 生命周期钩子） */
const Host = defineComponent({
  setup() {
    return { recruiter: useAiRecruiter() }
  },
  template: '<div />',
})

/**
 * 构造 SSE 流式响应体
 * @param {string[]} chunks - 原始 SSE 文本分块
 * @returns {{ok: true, status: 200, body: {getReader(): {read(): Promise<{done, value?}>}}}}
 */
function createSSEChunks(chunks) {
  const encoder = new TextEncoder()
  let i = 0
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        return {
          read() {
            if (i >= chunks.length) {
              return Promise.resolve({ done: true, value: undefined })
            }
            return Promise.resolve({ done: false, value: encoder.encode(chunks[i++]) })
          },
        }
      },
    },
  }
}

describe('useAiRecruiter', () => {
  let wrapper
  let api

  beforeEach(() => {
    vi.mocked(trackEvent).mockClear()
    wrapper = mount(Host)
    api = wrapper.vm.recruiter
  })

  afterEach(() => {
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  describe('initSession', () => {
    it.each([
      [false, { sessionId: 'bad', welcome: '错误响应' }],
      [true, { error: '服务未启用' }],
      [true, { sessionId: '  ', welcome: '无效会话' }],
    ])('拒绝无效会话并可重新建立（HTTP ok=%s, body=%o）', async (ok, body) => {
      const request = vi.fn()
        .mockResolvedValueOnce({ ok, json: async () => body })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ sessionId: 'valid', welcome: '欢迎' }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ suggestions: [] }) })
      vi.stubGlobal('fetch', request)
      await api.initSession()
      expect(api.error.value).toBeTruthy()
      expect(api.messages.value).toEqual([])
      expect(api.sessionId.value).toBeNull()
      expect(request).toHaveBeenCalledTimes(1)
      await api.initSession()
      expect(api.error.value).toBeNull()
      expect(api.sessionId.value).toBe('valid')
    })

    it('关闭中止建会话，旧响应不能覆盖重开的会话', async () => {
      let resolveOld
      const lateResponse = new Promise((resolve) => { resolveOld = resolve })
      const request = vi.fn()
        .mockReturnValueOnce(lateResponse)
        .mockResolvedValueOnce({ ok: true, json: async () => ({ sessionId: 'new', welcome: '新' }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ suggestions: [] }) })
      vi.stubGlobal('fetch', request)
      const old = api.initSession()
      api.cancel()
      expect(request.mock.calls[0][1].signal.aborted).toBe(true)
      await api.initSession()
      resolveOld({ ok: true, json: async () => ({ sessionId: 'old', welcome: '旧' }) })
      await old
      expect(api.sessionId.value).toBe('new')
      expect(api.messages.value).toEqual([{ role: 'assistant', content: '新' }])
    })

    it('成功后设置 sessionId、写入欢迎语并加载快捷建议', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url) => {
        if (String(url).includes('/suggest')) {
          return { ok: true, json: async () => ({ suggestions: ['玩法偏好', '提交申请'] }) }
        }
        return { ok: true, json: async () => ({ sessionId: 'sess-1', welcome: '欢迎加入' }) }
      }))

      await api.initSession()

      await flushPromises()
      expect(api.sessionId.value).toBe('sess-1')
      expect(api.messages.value).toHaveLength(1)
      expect(api.messages.value[0]).toMatchObject({ role: 'assistant', content: '欢迎加入' })
      expect(api.suggestions.value).toEqual(['玩法偏好', '提交申请'])
      expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/recruiter\/suggest$/), expect.objectContaining({
        method: 'POST', body: JSON.stringify({ sessionId: 'sess-1' })
      }))
    })

    it('网络失败时设置连接错误', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

      await api.initSession()

      expect(api.sessionId.value).toBeNull()
      expect(api.error.value).toBe('连接失败,请稍后重试')
    })
  })

  describe('sendMessage', () => {
    beforeEach(async () => {
      vi.stubGlobal('fetch', vi.fn(async (url) => {
        if (String(url).includes('/session')) {
          return { ok: true, json: async () => ({ sessionId: 'sess-1', welcome: '欢迎加入' }) }
        }
        if (String(url).includes('/suggest')) {
          return { ok: true, json: async () => ({ suggestions: ['时机成熟'] }) }
        }
        if (String(url).includes('/chat')) {
          return createSSEChunks([
            'event: content\ndata: {"content": "你"}\n\n',
            'event: content\ndata: {"content": "好"}\n\n',
            'event: metadata\ndata: {"content": "这条不应拼接"}\n\n',
            'event: profile\ndata: {"profile": {"playStyle": ["pvp"], "timeCommit": "每晚"}, "turnCount": 2}\n\n',
            'event: done\ndata: {}\n\n',
          ])
        }
        throw new Error(`unexpected url: ${url}`)
      }))

      await api.initSession()
      vi.clearAllMocks()
    })

    it('空白内容不发请求也不记尝试', async () => {
      expect(await api.sendMessage('  ')).toBe(false)
      expect(fetch).not.toHaveBeenCalled()
      expect(trackEvent).not.toHaveBeenCalled()
    })

    it('只统计实际发送：重试分开计数，失败与成功互斥，不携带对话和会话信息', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 503 })
      const first = api.sendMessage('私密内容')
      expect(trackEvent.mock.calls).toEqual([['recruiter_chat_attempt']])
      expect(await api.sendMessage('流式中的重复发送')).toBe(false)
      expect(await first).toBe(false)
      expect(await api.sendMessage('私密内容')).toBe(true)
      expect(trackEvent.mock.calls).toEqual([
        ['recruiter_chat_attempt'], ['recruiter_chat_fail'],
        ['recruiter_chat_attempt'], ['recruiter_chat_turn', { messageLength: 4, totalMessages: 3 }],
      ])
    })

    it('正常流式：追加用户消息并累计 assistant 内容', async () => {
      await api.sendMessage('我偏好 PVP')

      // initSession 的欢迎语 + 用户消息 + assistant 流式消息
      expect(api.messages.value).toHaveLength(3)
      expect(api.messages.value[1]).toMatchObject({ role: 'user', content: '我偏好 PVP' })
      expect(api.messages.value[2].content).toBe('你好')
      expect(api.isStreaming.value).toBe(false)
    })

    it('拆分的 error 事件保留已到达内容，不再接收后续数据', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(createSSEChunks([
        'event: token\ndata: {"content":"前半"}\n\nevent: error\n',
        'data: {"error":"回答已中断"}\n\nevent: token\ndata: {"content":"错"}\n\n',
      ]))
      expect(await api.sendMessage('问题')).toBe(false)
      expect(api.error.value).toBe('回答已中断')
      expect(api.messages.value.at(-1).content).toBe('前半')
      expect(api.isStreaming.value).toBe(false)
    })

    it('无 done 的 EOF 不是成功，错误后可重新发送', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(createSSEChunks(['event: token\ndata: {"content":"部分"}\n\n']))
      expect(await api.sendMessage('问题')).toBe(false)
      expect(api.error.value).toContain('中断')
      expect(await api.sendMessage('问题')).toBe(true)
      expect(api.error.value).toBeNull()
    })

    it('收到 profile 事件时同步画像与轮次', async () => {
      await api.sendMessage('我偏好 PVP')

      expect(api.profile.playStyle).toEqual(['pvp'])
      expect(api.profile.timeCommit).toBe('每晚')
      expect(api.turnCount.value).toBe(2)
    })

    it('无 sessionId 时直接返回，不发请求', async () => {
      api.reset()

      await api.sendMessage('hello')

      expect(vi.mocked(fetch)).not.toHaveBeenCalled()
      expect(trackEvent).not.toHaveBeenCalled()
    })

    it('流式进行中再次发送被忽略', async () => {
      api.isStreaming.value = true

      await api.sendMessage('hello')

      expect(vi.mocked(fetch)).not.toHaveBeenCalled()
      expect(trackEvent).not.toHaveBeenCalled()
    })

    it('HTTP 非 2xx 时按通讯中断处理并移除空消息', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 500, body: null })

      await api.sendMessage('hello')

      expect(api.error.value).toBe('通讯中断,请重试')
      // 初始欢迎语 + 用户消息（空 assistant 已移除）
      expect(api.messages.value).toHaveLength(2)
      expect(api.isStreaming.value).toBe(false)
    })

    it('流读取异常时按通讯中断处理', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new Error('stream broken'))

      await api.sendMessage('hello')

      expect(api.error.value).toBe('通讯中断,请重试')
      expect(api.messages.value).toHaveLength(2)
    })

    it('忽略非法 JSON 行，不抛错', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(createSSEChunks([
        'event: content\ndata: {invalid json}\n\n',
        'event: content\ndata: {"content": "ok"}\n\n',
      ]))

      await api.sendMessage('hello')

      expect(api.messages.value[2].content).toBe('ok')
    })
  })

  describe('loadSuggestions（经 initSession 间接验证）', () => {
    it('建议加载失败时静默，不影响会话初始化', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url) => {
        if (String(url).includes('/session')) {
          return { ok: true, json: async () => ({ sessionId: 'sess-1', welcome: 'w' }) }
        }
        throw new Error('suggest down')
      }))

      await api.initSession()

      expect(api.sessionId.value).toBe('sess-1')
      expect(api.suggestions.value).toEqual([])
      expect(api.error.value).toBeNull()
    })
  })

  describe('reset', () => {
    it('清空全部会话状态', () => {
      api.sessionId.value = 'sess-1'
      api.messages.value = [{ role: 'user', content: 'hi' }]
      api.profile.playStyle = ['pvp']
      api.profile.timeCommit = '每晚'
      api.turnCount.value = 3
      api.suggestions.value = ['a']
      api.isStreaming.value = true
      api.error.value = 'x'

      api.reset()

      expect(api.sessionId.value).toBeNull()
      expect(api.messages.value).toEqual([])
      expect(api.profile.playStyle).toEqual([])
      expect(api.profile.timeCommit).toBe('')
      expect(api.profile.shipPref).toEqual([])
      expect(api.profile.skillLevel).toBe('')
      expect(api.turnCount.value).toBe(0)
      expect(api.suggestions.value).toEqual([])
      expect(api.isStreaming.value).toBe(false)
      expect(api.error.value).toBeNull()
    })
  })

  describe('生命周期', () => {
    it('组件卸载时自动 reset 清理会话状态', () => {
      api.sessionId.value = 'sess-1'
      api.messages.value = [{ role: 'user', content: 'hi' }]

      wrapper.unmount()

      expect(api.sessionId.value).toBeNull()
      expect(api.messages.value).toEqual([])
    })
  })
})
