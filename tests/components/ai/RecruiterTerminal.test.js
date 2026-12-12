import { consumeJoinProfile } from '@/services/joinProfile'
/**
 * @file RecruiterTerminal 组件测试
 * @description 覆盖终端容器：开合、全屏、消息发送、快捷建议跳转、错误展示、会话初始化
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref, reactive } from 'vue'
import RecruiterTerminal from '@/components/ai/RecruiterTerminal.vue'
import { useAiRecruiter } from '@/composables/useAiRecruiter'
import { useMcpAgent } from '@/composables/useMcpAgent'
import { trackEvent } from '@/services/analyticsService'
import { useRouter } from 'vue-router'

vi.mock('@/composables/useAiRecruiter', () => ({
  useAiRecruiter: vi.fn(),
}))

vi.mock('@/composables/useMcpAgent', () => ({
  useMcpAgent: vi.fn(),
}))

vi.mock('@/services/analyticsService', () => ({
  trackEvent: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRouter: vi.fn(() => ({ push: vi.fn() })),
}))

describe('RecruiterTerminal 组件', () => {
  let mockApi
  let mockAgent
  let pushMock

  beforeEach(() => {
    mockApi = {
      sessionId: ref('ready'),
      isConnecting: ref(false),
      cancel: vi.fn(),
      messages: ref([]),
      profile: reactive({ playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' }),
      suggestions: ref([]),
      isStreaming: ref(false),
      error: ref(null),
      initSession: vi.fn().mockResolvedValue(undefined),
      sendMessage: vi.fn().mockResolvedValue(true),
      reset: vi.fn(),
    }
    vi.mocked(useAiRecruiter).mockReturnValue(mockApi)
    mockAgent = {
      cancel: vi.fn(),
      messages: ref([]),
      isStreaming: ref(false),
      error: ref(null),
      toolCallCount: ref(0),
      sendMessage: vi.fn().mockResolvedValue(true),
      reset: vi.fn(),
    }
    vi.mocked(useMcpAgent).mockReturnValue(mockAgent)
    pushMock = vi.fn()
    vi.mocked(useRouter).mockReturnValue({ push: pushMock })
    vi.clearAllMocks()
  })

  it('关闭状态不创建会话，首次打开才初始化，重开沿用原会话', async () => {
    mockApi.sessionId.value = null
    mockApi.initSession.mockImplementationOnce(async () => { mockApi.sessionId.value = 'ready' })
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: false } })
    await flushPromises()
    expect(wrapper.find('.recruiter-terminal').exists()).toBe(false)
    expect(mockApi.initSession).not.toHaveBeenCalled()
    await wrapper.setProps({ isOpen: true })
    expect(mockApi.initSession).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ isOpen: false })
    await wrapper.setProps({ isOpen: true })
    expect(mockApi.initSession).toHaveBeenCalledTimes(1)
  })

  it('isOpen=true 时渲染终端与状态文案', () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    expect(wrapper.find('.recruiter-terminal').exists()).toBe(true)
    expect(wrapper.text()).toContain('// AI 指挥官')
    expect(wrapper.text()).toContain('在线')
  })

  it('流式期间显示通讯中状态文案', () => {
    mockApi.isStreaming.value = true
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    expect(wrapper.text()).toContain('通讯中...')
    expect(wrapper.find('.chat-input').attributes('disabled')).toBeDefined()
  })

  it('点击全屏按钮切换 fullscreen 状态', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    expect(wrapper.find('.recruiter-terminal').classes()).not.toContain('fullscreen')
    await wrapper.find('button[aria-label="全屏"]').trigger('click')
    expect(wrapper.find('.recruiter-terminal').classes()).toContain('fullscreen')
    await wrapper.find('button[aria-label="退出全屏"]').trigger('click')
    expect(wrapper.find('.recruiter-terminal').classes()).not.toContain('fullscreen')
  })

  it('点击关闭按钮触发 close 事件', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    await wrapper.find('button[aria-label="关闭终端"]').trigger('click')
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('按下 Escape 键触发 close', () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toBeTruthy()
    wrapper.unmount()
  })

  it('输入消息按回车发送并清空输入框，组件不重复上报流式请求', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    const input = wrapper.find('.chat-input')
    await input.setValue('我想加入舰队')
    await input.trigger('keydown.enter')
    await flushPromises()
    expect(mockApi.sendMessage).toHaveBeenCalledWith('我想加入舰队')
    expect(input.element.value).toBe('')
    expect(trackEvent).not.toHaveBeenCalled()
  })

  it('建会话未就绪时保留输入，失败后同一草稿可重试', async () => {
    mockApi.sessionId.value = null
    mockApi.isConnecting.value = true
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    const input = wrapper.find('.chat-input')
    await input.setValue('保留的草稿')
    await input.trigger('keydown.enter')
    expect(mockApi.sendMessage).not.toHaveBeenCalled()
    expect(input.element.value).toBe('保留的草稿')
    mockApi.isConnecting.value = false
    mockApi.error.value = '连接失败'
    await input.trigger('keydown.enter')
    await flushPromises()
    expect(mockApi.sendMessage).not.toHaveBeenCalled()
    expect(input.element.value).toBe('保留的草稿')
    expect(trackEvent).not.toHaveBeenCalled()
    mockApi.initSession.mockImplementationOnce(async () => {
      mockApi.sessionId.value = 'reconnected'
      mockApi.error.value = null
    })
    await input.trigger('keydown.enter')
    await flushPromises()
    expect(mockApi.sendMessage).toHaveBeenCalledWith('保留的草稿')
    expect(input.element.value).toBe('')
  })

  it('对话失败不清空输入或记录成功轮次，关闭时取消请求', async () => {
    mockApi.sendMessage.mockResolvedValueOnce(false)
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    const input = wrapper.find('.chat-input')
    await input.setValue('重试这条')
    await input.trigger('keydown.enter')
    await flushPromises()
    expect(input.element.value).toBe('重试这条')
    expect(trackEvent).not.toHaveBeenCalled()
    await wrapper.setProps({ isOpen: false })
    expect(mockApi.cancel).toHaveBeenCalled()
    expect(mockAgent.cancel).toHaveBeenCalled()
  })

  it('中文输入法选词时的回车和 Escape 不发送、不关闭；确认后单次发送', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    const input = wrapper.get('.chat-input')
    await input.setValue('加入舰队')
    await input.trigger('keydown', { key: 'Enter', isComposing: true })
    await input.trigger('keydown', { key: 'Enter', keyCode: 229 })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }))
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(mockApi.sendMessage).not.toHaveBeenCalled()
    expect(input.element.value).toBe('加入舰队')
    await input.trigger('keydown.enter')
    expect(mockApi.sendMessage).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('对话与 AGENT 支持方向键切换，流式传输期间锁定模式', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true }, attachTo: document.body })
    const [chat, agent] = wrapper.findAll('[role=tab]')
    await chat.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(agent.element)
    expect(agent.attributes('aria-selected')).toBe('true')
    expect(chat.attributes('tabindex')).toBe('-1')
    mockAgent.isStreaming.value = true
    await wrapper.vm.$nextTick()
    await agent.trigger('keydown', { key: 'ArrowLeft' })
    expect(agent.attributes('aria-selected')).toBe('true')
    mockAgent.isStreaming.value = false
    await wrapper.vm.$nextTick()
    await agent.trigger('keydown', { key: 'Home' })
    expect(document.activeElement).toBe(chat.element)
    expect(chat.attributes('aria-selected')).toBe('true')
    wrapper.unmount()
  })

  it('点击发送按钮发送消息', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    const input = wrapper.find('.chat-input')
    await input.setValue('你好')
    await wrapper.find('.send-btn').trigger('click')
    expect(mockApi.sendMessage).toHaveBeenCalledWith('你好')
  })

  it('空输入时不发送', async () => {
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    await wrapper.find('.chat-input').trigger('keydown.enter')
    expect(mockApi.sendMessage).not.toHaveBeenCalled()
  })

  it('展示错误信息到错误条', async () => {
    mockApi.error.value = '通讯中断,请重试'
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    expect(wrapper.find('.error-bar').exists()).toBe(true)
    expect(wrapper.find('.error-bar__text').text()).toBe('通讯中断,请重试')
  })

  it('点击「提交申请」建议：跳转申请页携带画像并埋点', async () => {
    mockApi.suggestions.value = ['提交申请', '介绍一下舰队']
    mockApi.profile.playStyle = ['pvp']
    mockApi.profile.timeCommit = '每晚'
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    await flushPromises()

    await wrapper.findAll('.suggestion-bubble')[0].trigger('click')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledTimes(1)
    expect(pushMock).toHaveBeenCalledWith('/join')
    const decoded = consumeJoinProfile()
    expect(consumeJoinProfile()).toBeNull()
    expect(decoded.playStyle).toEqual(['pvp'])
    expect(decoded.timeCommit).toBe('每晚')
    expect(trackEvent).toHaveBeenCalledWith('recruiter_profile_prefill', { via: 'suggestion' })
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('点击普通建议发送为消息', async () => {
    mockApi.suggestions.value = ['介绍一下舰队']
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    await flushPromises()
    await wrapper.find('.suggestion-bubble').trigger('click')
    expect(mockApi.sendMessage).toHaveBeenCalledWith('介绍一下舰队')
  })

  it('卸载时移除键盘监听', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
    wrapper.unmount()
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function))
    removeSpy.mockRestore()
  })

  describe('Agent 模式（MCP 工具调用）', () => {
    it('默认 chat 模式：显示画像面板与快捷建议，AGENT 未激活', () => {
      const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
      expect(wrapper.find('.side-panel').exists()).toBe(true)
      expect(wrapper.find('.mode-switch__btn--active').text()).toBe('对话')
      expect(wrapper.text()).toContain('// AI 指挥官')
    })

    it('切换到 AGENT：标题变化、画像面板与快捷建议隐藏', async () => {
      const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
      const agentBtn = wrapper.findAll('.mode-switch__btn').find((b) => b.text() === 'AGENT')
      await agentBtn.trigger('click')

      expect(wrapper.text()).toContain('AI 指挥官 · AGENT')
      expect(wrapper.find('.side-panel').exists()).toBe(false)
      expect(wrapper.find('.suggestion-bubble').exists()).toBe(false)
      expect(wrapper.find('.chat-input').attributes('placeholder')).toContain('Agent')
    })

    it('AGENT 模式只调用 agent.sendMessage，组件不重复上报', async () => {
      const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
      const agentBtn = wrapper.findAll('.mode-switch__btn').find((b) => b.text() === 'AGENT')
      await agentBtn.trigger('click')

      const input = wrapper.find('.chat-input')
      await input.setValue('舰队有几艘船？')
      await input.trigger('keydown.enter')
      await flushPromises()

      expect(mockAgent.sendMessage).toHaveBeenCalledWith('舰队有几艘船？')
      expect(mockApi.sendMessage).not.toHaveBeenCalled()
      expect(trackEvent).not.toHaveBeenCalled()
    })

    it('AGENT 模式渲染 agent 消息流（含工具轨迹）', async () => {
      mockAgent.messages.value = [
        { role: 'user', content: 'hi' },
        { role: 'tool', content: '', toolCall: { name: 'query_fleet', arguments: {}, ok: true, resultPreview: '{}' } },
      ]
      const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
      const agentBtn = wrapper.findAll('.mode-switch__btn').find((b) => b.text() === 'AGENT')
      await agentBtn.trigger('click')

      expect(wrapper.find('.chat-message--tool').exists()).toBe(true)
      expect(wrapper.text()).toContain('query_fleet')
    })

    it('AGENT 流式中禁用输入与模式切换', async () => {
      const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
      const agentBtn = wrapper.findAll('.mode-switch__btn').find((b) => b.text() === 'AGENT')
      await agentBtn.trigger('click')

      mockAgent.isStreaming.value = true
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.chat-input').attributes('disabled')).toBeDefined()
      expect(wrapper.findAll('.mode-switch__btn')[0].attributes('disabled')).toBeDefined()
      expect(wrapper.text()).toContain('通讯中...')
    })

    it('AGENT 模式错误显示 agent 错误', async () => {
      mockAgent.error.value = '通讯中断,请重试'
      const wrapper = mount(RecruiterTerminal, { props: { isOpen: true } })
      const agentBtn = wrapper.findAll('.mode-switch__btn').find((b) => b.text() === 'AGENT')
      await agentBtn.trigger('click')

      expect(wrapper.find('.error-bar__text').text()).toBe('通讯中断,请重试')
    })
  })
})
