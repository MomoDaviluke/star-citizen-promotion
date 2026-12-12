import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ProjectsAdmin from '@/views/admin/ProjectsAdmin.vue'
import PilotsAdmin from '@/views/admin/PilotsAdmin.vue'
import MembersAdmin from '@/views/admin/MembersAdmin.vue'

const api = vi.hoisted(() => ({
  getProjects: vi.fn(), getMembers: vi.fn(), getPilots: vi.fn(),
  updateProject: vi.fn(), updatePilot: vi.fn(), updateMember: vi.fn()
}))
vi.mock('@/services', () => ({ dataService: api }))

const cases = [
  { component: ProjectsAdmin, noun: 'Project', status: 'cancelled', label: '已取消', scope: '精选' },
  { component: MembersAdmin, noun: 'Member', status: 'retired', label: '已退役', scope: '活跃成员' },
  { component: PilotsAdmin, noun: 'Pilot', status: 'kia', label: 'KIA', scope: '舰船' }
]

describe.each(cases)('后台 $noun 名册', ({ component, noun, status, label, scope }) => {
  const read = api['get' + noun + 's']
  const save = api['update' + noun]
  const row = { id: 'r1', name: '初始记录', role: '工程师', status, ship: 'Aurora', missions: 4, kills: 12 }
  beforeEach(() => {
    vi.resetAllMocks()
    read.mockResolvedValue({ success: true, data: [row] })
  })

  it('显示编辑范围、状态，跨页数据可回读', async () => {
    read.mockResolvedValueOnce({
      success: true, data: [{ ...row, id: 'r0', name: '第一页', status: 'active' }],
      pagination: { total: 2, hasMore: true, offset: 0, limit: 1 }
    })
    const wrapper = mount(component)
    await flushPromises()
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }), { managed: true })
    expect(wrapper.text()).toContain(scope)
    expect(wrapper.text()).toContain('第一页')
    expect(wrapper.text()).toContain('初始记录')
    expect(wrapper.get('.filter-select').text()).toContain(label)
    await wrapper.get('.filter-select').setValue(status)
    expect(wrapper.text()).not.toContain('第一页')
    expect(wrapper.text()).toContain('初始记录')
    if (noun === 'Pilot') expect(wrapper.get('.pilot-card').text()).toContain('Aurora')
    wrapper.unmount()
  })

  it('只展示服务端回读值；写入后回读失败可重试，不能再次提交原写入', async () => {
    const wrapper = mount(component)
    await flushPromises()
    await wrapper.findAll('button').find(b => b.text() === '编辑').trigger('click')
    expect(wrapper.get('form select').element.value).toBe(status)
    save.mockResolvedValue({ success: true, data: row })
    read.mockRejectedValueOnce(new Error('offline'))
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('[role=alert]').text()).toContain('已保存')
    expect(wrapper.text()).not.toContain('初始记录')
    read.mockResolvedValueOnce({ success: true, data: [{ ...row, name: '回读数据' }] })
    await wrapper.get('[role=alert] button').trigger('click')
    await flushPromises()
    expect(save).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('回读数据')
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('加载错误不是空名册，保存失败保留编辑内容', async () => {
    read.mockResolvedValueOnce({ success: false })
    const wrapper = mount(component)
    await flushPromises()
    expect(wrapper.find('.empty-state').exists()).toBe(false)
    await wrapper.get('[role=alert] button').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(b => b.text() === '编辑').trigger('click')
    save.mockRejectedValueOnce(new Error('请稍后重试'))
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('form').text()).toContain('请稍后重试')
    expect(wrapper.get('form input').element.value).toBe('初始记录')
    wrapper.unmount()
  })
})
