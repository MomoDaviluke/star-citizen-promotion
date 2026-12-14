import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import Settings from '@/views/admin/Settings.vue'
import { dataService } from '@/services'

vi.mock('@/services', () => ({
  dataService: { getSiteSettings: vi.fn(), updateSiteSettings: vi.fn() }
}))

describe('站点信息', () => {
  beforeEach(() => vi.resetAllMocks())

  it('读取已保存值，只写入站点信息并回读确认', async () => {
    const data = { siteName: '旧名称', siteDescription: '', contactEmail: 'team@example.com' }
    dataService.getSiteSettings.mockResolvedValueOnce({ success: true, data })
      .mockResolvedValueOnce({ success: true, data: { ...data, siteName: '新名称' } })
    dataService.updateSiteSettings.mockResolvedValueOnce({ success: true })
    const wrapper = mount(Settings)
    await flushPromises()
    const input = wrapper.get('input[type=text]')
    expect(input.element.value).toBe('旧名称')
    await input.setValue('新名称')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(dataService.updateSiteSettings).toHaveBeenCalledWith({ ...data, siteName: '新名称' })
    expect(dataService.getSiteSettings).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('已保存')
    expect(wrapper.text()).not.toContain('清除所有数据')
    expect(wrapper.get('.danger-item button').text()).toContain('数据库结构检查')
    expect(wrapper.text()).toContain('只读')
    expect(wrapper.text()).not.toMatch(/补建|填充初始数据|初始化检查/)
    expect(wrapper.findAll('input[type=checkbox]:enabled')).toHaveLength(0)
  })

  it('读取失败不允许用默认值覆盖数据', async () => {
    dataService.getSiteSettings.mockRejectedValueOnce(new Error('503'))
    const wrapper = mount(Settings)
    await flushPromises()
    expect(wrapper.get('button[type=submit]').element.disabled).toBe(true)
    expect(wrapper.text()).toContain('重试')
  })
})
