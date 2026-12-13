import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import PageTransition from '@/components/common/PageTransition.vue'

it('首屏静止，连续切页独立计时，减弱动态立即清理', async () => {
  vi.useFakeTimers()
  const page = mount(PageTransition, { props: { path: '/' } })
  const sweep = () => page.find('.flight-sweep')
  try {
    expect(sweep().exists()).toBe(false)
    await page.setProps({ path: '/fleet' })
    expect(sweep().attributes('data-tone')).toBe('steel')
    await vi.advanceTimersByTimeAsync(200)
    await page.setProps({ path: '/fleet/1' })
    await vi.advanceTimersByTimeAsync(170)
    expect(page.get('.flight-page').attributes('data-flight-direction')).toBe('depth')
    expect(sweep().exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(190)
    expect(sweep().exists()).toBe(false)
    await page.setProps({ path: '/' })
    expect(sweep().attributes('data-direction')).toBe('backward')
    document.body.classList.add('reduce-motion')
    await vi.advanceTimersByTimeAsync(0)
    expect(sweep().exists()).toBe(false)
  } finally {
    page.unmount()
    document.body.classList.remove('reduce-motion')
    vi.useRealTimers()
  }
})
