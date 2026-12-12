import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { dataService } from '@/services/dataService.js'
import { createRouter, createWebHistory } from 'vue-router'

const mockRouter = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', name: 'home', component: { template: '<div>Home</div>' } }]
})

vi.mock('@/services/dataService.js', () => ({
  dataService: {
    getStats: vi.fn(() => Promise.resolve({ success: true, data: { stats: [] }, summary: {} })),
    getApplications: vi.fn(() => Promise.resolve({ success: true, data: [] })),
    getActivityLogs: vi.fn(() => Promise.resolve({ success: true, data: [] }))
  }
}))

vi.mock('@/services/authService.js', () => ({
  authService: {
    getUser: vi.fn(() => ({ id: '1', role: 'admin' })),
    isAuthenticated: vi.fn(() => true)
  }
}))

describe('Dashboard 视图', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('应能正确导入组件', async () => {
    const { default: Dashboard } = await import('@/views/admin/Dashboard.vue')
    expect(Dashboard).toBeDefined()
  })

  it('统计用真实 summary 和待审总数，隐藏无来源的趋势', async () => {
    dataService.getStats.mockResolvedValueOnce({ summary: { activeMembers: 8, activeProjects: 0, activePilots: 3 } })
    dataService.getApplications.mockResolvedValueOnce({ success: true, data: [], pagination: { total: 22 } })
    const { default: Dashboard } = await import('@/views/admin/Dashboard.vue')
    const wrapper = mount(Dashboard, { global: { stubs: { RouterLink: true } } })
    await flushPromises()
    expect(wrapper.findAll('.stat-value').map(el => el.text())).toEqual(['8', '0', '22', '3'])
    expect(wrapper.find('.stat-trend').exists()).toBe(false)
  })

  it('应正确渲染', async () => {
    const { default: Dashboard } = await import('@/views/admin/Dashboard.vue')
    const wrapper = mount(Dashboard, {
      global: { plugins: [mockRouter], stubs: { RouterLink: true, AdminLayout: true } }
    })
    expect(wrapper.exists()).toBe(true)
  })
})
