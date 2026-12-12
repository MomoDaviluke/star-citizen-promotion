import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { dataService } from '@/services'
import ApplicationStatus from '@/views/ApplicationStatus.vue'

vi.mock('@/services', () => ({ dataService: { getApplicationStatus: vi.fn() } }))

function view() {
  return mount(ApplicationStatus, { global: { stubs: { RouterLink: true, PageTitle: true } } })
}
async function query(wrapper) {
  await wrapper.get('input').setValue('a'.repeat(64))
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}
beforeEach(() => vi.resetAllMocks())

describe('公开申请状态', () => {
  it('只显示状态与提交日期，即使响应意外携带更多字段', async () => {
    dataService.getApplicationStatus.mockResolvedValue({ success: true, data: {
      status: 'approved', created_at: '2026-08-01T12:00:00Z', name: 'PRIVATE_NAME', discord: 'PRIVATE_CHAT', reason: 'PRIVATE_NOTE',
    } })
    const w = view()
    await query(w)
    expect(w.get('.status-text').text()).toBe('已通过')
    expect(w.get('.result-content').text()).toContain('2026')
    expect(w.text()).not.toMatch(/PRIVATE_/)
    expect(w.get('.next-steps a').attributes('href')).toMatch(/^https:\/\//)
    expect(w.get('label').attributes('for')).toBe(w.get('input').attributes('id'))
  })
  it('成功返回空记录时才显示未找到', async () => {
    dataService.getApplicationStatus.mockResolvedValue({ success: true, data: null })
    const w = view()
    await query(w)
    expect(w.text()).toContain('未找到申请记录')
    expect(w.find('[role=alert]').exists()).toBe(false)
  })
  it('服务暂不可用时不提示重新申请，保留回执供重试', async () => {
    dataService.getApplicationStatus
      .mockRejectedValueOnce(Object.assign(new Error('test'), {status: 503}))
      .mockResolvedValueOnce({success: true, data: {status: 'pending', created_at: '2026-08-01T00:00:00Z'}})
    const w = view()
    await query(w)
    expect(w.get('[role=alert]').text()).toContain('重试')
    expect(w.text()).not.toContain('未找到申请记录')
    expect(w.get('input').element.value).toBe('a'.repeat(64))
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('.status-text').text()).toBe('审核中')
    expect(w.find('[role=alert]').exists()).toBe(false)
  })
})
