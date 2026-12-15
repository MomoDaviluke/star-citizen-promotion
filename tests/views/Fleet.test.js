import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { fleetService } from '@/services/fleetService.js'
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'

const mockRouter = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: { template: '<div>Home</div>' } },
    { path: '/fleet', name: 'fleet', component: { template: '<div>Fleet</div>' } }
  ]
})

vi.mock('@/services/fleetService.js', () => ({
  fleetService: {
    getFleet: vi.fn(() => Promise.resolve({ success: true, data: [] }))
  }
}))

vi.mock('@/services/authService.js', () => ({
  authService: {
    isAuthenticated: vi.fn(() => false),
    getUser: vi.fn(() => null)
  }
}))

describe('Fleet 视图', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('应能正确导入组件', async () => {
    const { default: Fleet } = await import('@/views/Fleet.vue')
    expect(Fleet).toBeDefined()
  })

  it('应正确渲染', async () => {
    const { default: Fleet } = await import('@/views/Fleet.vue')
    const wrapper = mount(Fleet, {
      global: { plugins: [mockRouter, createPinia()], stubs: { RouterLink: true } }
    })
    expect(wrapper.exists()).toBe(true)
  })
})

describe('公网舰库以 API 为准', () => {
  async function render() {
    vi.stubEnv('VITE_USE_API', 'true')
    const { default: Fleet } = await import('@/views/Fleet.vue')
    const wrapper = mount(Fleet, {
      global: { plugins: [mockRouter, createPinia()], stubs: { RouterLink: { template: '<a><slot /></a>' } } }
    })
    await flushPromises()
    vi.unstubAllEnvs()
    return wrapper
  }

  it('显示后台新增及更名，隐藏已删除的本地舰船', async () => {
    fleetService.getFleet.mockResolvedValueOnce([
      { id: 'arrow', name: '新版箭头', ship: 'Anvil Arrow', category: 'combat' },
      { id: 'new', name: '新舰', ship: 'New', category: 'support' }
    ])
    const wrapper = await render()
    expect(wrapper.text()).toContain('新版箭头')
    expect(wrapper.text()).toContain('新舰')
    expect(wrapper.text()).not.toContain('400i')
    expect(wrapper.text()).toContain('Anvil Aerospace')
  })

  it('空库不复活离线数据', async () => {
    fleetService.getFleet.mockResolvedValueOnce([])
    expect((await render()).text()).toContain('未找到匹配舰船')
  })

  it('网络中断时仍可浏览 V6 舰库', async () => {
    fleetService.getFleet.mockRejectedValueOnce(new Error('offline'))
    expect((await render()).text()).toContain('Anvil Arrow')
  })
})
