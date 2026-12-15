import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import CalendarHeader from '@/components/calendar/CalendarHeader.vue'
import MetricCardsGrid from '@/components/admin/monitor/MetricCardsGrid.vue'
import ApplicationFilters from '@/components/admin/applications/ApplicationFilters.vue'
import TerminalHeader from '@/components/ai/TerminalHeader.vue'

it('announces month changes and hides create for guests', async () => {
  const goNext = vi.fn()
  const header = mount(CalendarHeader, { props: { formattedDate: '五月', goNext, viewModes: [] } })
  expect(header.get('[aria-live="polite"]').text()).toBe('五月')
  expect(header.text()).not.toContain('创建任务')
  await header.findAll('button')[2].trigger('click')
  expect(goNext).toHaveBeenCalledOnce()
})

it('renders metric level and history', () => {
  const grid = mount(MetricCardsGrid, { props: { resourceCards: [{ key: 'cpu', level: 'warn', path: 'M0 0' }] } })
  expect(grid.get('.metric-value').classes()).toContain('warn')
  expect(grid.get('path').attributes('d')).toBe('M0 0')
})

it('emits the selected review status', async () => {
  const filters = mount(ApplicationFilters)
  await filters.get('[aria-label="申请状态"]').setValue('approved')
  expect(filters.emitted('update:statusFilter')).toEqual([['approved']])
})

it('locks mode switching while streaming', () => {
  const header = mount(TerminalHeader, { props: { mode: 'chat', activeStreaming: true }, global: { stubs: { HoloAvatar: true } } })
  const tabs = header.findAll('[role="tab"]')
  expect(tabs).toHaveLength(2)
  expect(tabs[0].attributes('aria-selected')).toBe('true')
  expect(tabs.every(tab => tab.element.disabled)).toBe(true)
})
