/**
 * @file 申请审核管理视图测试（M4-II 补测重写）
 * @description 覆盖状态筛选、关键词搜索、审核操作（通过/拒绝后本地列表与弹窗同步）、
 *              分页翻页、详情弹窗开关、TD-27 pagination 兜底、加载失败可重试。
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const dataServiceMock = vi.hoisted(() => ({
  getApplications: vi.fn(),
  updateApplicationStatus: vi.fn()
}))

vi.mock('@/services', () => ({
  dataService: dataServiceMock
}))

vi.mock('@/utils/logger.js', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() })
}))

import ApplicationsAdmin from '@/views/admin/ApplicationsAdmin.vue'

const appRow = (id, overrides = {}) => ({
  id,
  name: `申请人${id}`,
  email: `${id}@example.com`,
  status: 'pending',
  createdAt: '2026-08-30T10:00:00Z',
  ...overrides
})

const mockApplications = [
  appRow('a1', { name: 'Alice', email: 'alice@example.com', status: 'pending' }),
  appRow('a2', { name: 'Bob', email: 'bob@test.com', status: 'approved' }),
  appRow('a3', { name: 'Carol', email: 'carol@example.com', status: 'rejected' })
]

async function mountAdmin(loadResponse) {
  dataServiceMock.getApplications.mockResolvedValueOnce(
    loadResponse ?? { success: true, data: mockApplications, pagination: { total: 3, limit: 20, offset: 0, hasMore: false } }
  )
  const wrapper = mount(ApplicationsAdmin, {
    global: {
      stubs: {
        RouterLink: true,
        Teleport: { template: '<div><slot /></div>' }
      }
    }
  })
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('ApplicationsAdmin 视图', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('挂载时加载申请列表', async () => {
    await mountAdmin()
    expect(dataServiceMock.getApplications).toHaveBeenCalledWith({ limit: 20, page: 1 })
  })

  it('渲染申请表格行', async () => {
    const wrapper = await mountAdmin()
    expect(wrapper.text()).toContain('Alice')
    expect(wrapper.text()).toContain('Bob')
    expect(wrapper.text()).toContain('Carol')
  })

  it('TD-27：响应缺 pagination 时不崩溃且保留本地默认值', async () => {
    const wrapper = await mountAdmin({ success: true, data: mockApplications }) // 无 pagination 字段
    expect(wrapper.vm.pagination).toEqual({ total: 0, limit: 20, offset: 0, hasMore: false })
  })

  it('翻页失败保留原记录并重试原页', async () => {
    const wrapper = await mountAdmin()
    dataServiceMock.getApplications.mockRejectedValueOnce(new Error('503'))
    await wrapper.vm.loadApplications(20)
    expect(wrapper.text()).toContain('Alice')
    expect(wrapper.text()).not.toContain('暂无申请记录')
    expect(wrapper.get('[role="alert"]').text()).toContain('重试')
    dataServiceMock.getApplications.mockResolvedValueOnce({ success: true, data: [appRow('22')] })
    await wrapper.get('[role="alert"] button').trigger('click')
    expect(dataServiceMock.getApplications).toHaveBeenLastCalledWith({ limit: 20, page: 2 })
    expect(wrapper.text()).toContain('申请人22')
  })

  it('跨页筛选和搜索交给服务端并回到第一页', async () => {
    const wrapper = await mountAdmin()
    dataServiceMock.getApplications.mockResolvedValueOnce({ success: true, data: [appRow('22')] })
    wrapper.vm.searchQuery = '  22 '
    wrapper.vm.statusFilter = 'pending'
    await vi.waitFor(() => expect(wrapper.text()).toContain('申请人22'))
    expect(dataServiceMock.getApplications).toHaveBeenLastCalledWith({
      status: 'pending', search: '22', limit: 20, page: 1
    })
  })

  it('搜索尚未完成时禁用旧的翻页入口', async () => {
    const wrapper = await mountAdmin({
      success: true, data: mockApplications, pagination: { total: 22, limit: 20, offset: 0, hasMore: true }
    })
    await wrapper.get('.search-input').setValue('待筛选')
    expect(wrapper.get('.pagination button:last-child').element.disabled).toBe(true)
    wrapper.unmount()
  })

  it('较早请求晚返回时不能覆盖当前页', async () => {
    const wrapper = await mountAdmin()
    let resolve
    dataServiceMock.getApplications.mockReturnValueOnce(new Promise(r => { resolve = r }))
    const old = wrapper.vm.loadApplications()
    dataServiceMock.getApplications.mockResolvedValueOnce({ success: true, data: [appRow('22')] })
    await wrapper.vm.loadApplications(20)
    resolve({ success: true, data: [] })
    await old
    expect(wrapper.text()).toContain('申请人22')
  })

  it('审核通过：调 API、更新本地行、同步打开中的弹窗', async () => {
    const wrapper = await mountAdmin()
    const updated = appRow('a1', { status: 'approved' })
    dataServiceMock.updateApplicationStatus.mockResolvedValueOnce({ success: true, data: updated })

    wrapper.vm.viewApplication(wrapper.vm.applications[0])
    expect(wrapper.vm.selectedApplication).toBeTruthy()

    await wrapper.vm.updateStatus('a1', 'approved')

    expect(dataServiceMock.updateApplicationStatus).toHaveBeenCalledWith('a1', 'approved')
    expect(wrapper.vm.applications.find(a => a.id === 'a1').status).toBe('approved')
    expect(wrapper.vm.selectedApplication.status).toBe('approved') // 弹窗同步
  })

  it('API 返回 success=false 时不更新本地状态', async () => {
    // 用独立的 a3 行，避免与前一用例已把 a1 改成 approved 的状态串扰
    const wrapper = await mountAdmin()
    dataServiceMock.updateApplicationStatus.mockResolvedValueOnce({ success: false })

    await wrapper.vm.updateStatus('a3', 'approved')
    expect(wrapper.vm.applications.find(a => a.id === 'a3').status).toBe('rejected') // 保持原状态
  })

  it('审核失败静默处理不崩溃', async () => {
    const wrapper = await mountAdmin()
    dataServiceMock.updateApplicationStatus.mockRejectedValueOnce(new Error('x'))
    await expect(wrapper.vm.updateStatus('a1', 'approved')).resolves.toBeUndefined()
  })

  it('详情弹窗开关', async () => {
    const wrapper = await mountAdmin()
    wrapper.vm.viewApplication(mockApplications[0])
    expect(wrapper.vm.selectedApplication).toEqual(mockApplications[0])
    wrapper.vm.closeModal()
    expect(wrapper.vm.selectedApplication).toBeNull()
  })

  it('分页：loadPage 以新 offset 重新加载', async () => {
    const wrapper = await mountAdmin()
    dataServiceMock.getApplications.mockClear()
    dataServiceMock.getApplications.mockResolvedValueOnce({ success: true, data: [], pagination: { total: 40, limit: 20, offset: 20, hasMore: false } })

    wrapper.vm.loadPage(20)
    await wrapper.vm.$nextTick()

    expect(dataServiceMock.getApplications).toHaveBeenCalledWith({ limit: 20, page: 2 })
  })

  it('formatDate 空值返回空串', async () => {
    const wrapper = await mountAdmin()
    expect(wrapper.vm.formatDate('')).toBe('')
    expect(wrapper.vm.formatDate('2026-08-30T10:00:00Z')).toContain('2026')
  })

  it('truncate 截断长文本并加省略号', async () => {
    const wrapper = await mountAdmin()
    expect(wrapper.vm.truncate('', 5)).toBe('')
    expect(wrapper.vm.truncate('short', 10)).toBe('short')
    expect(wrapper.vm.truncate('a'.repeat(20), 10)).toBe('aaaaaaaaaa...')
  })
})
