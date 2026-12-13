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

it('已移除光幕的迟到事件不会关闭新光幕或触发错误边界', async () => {
  const errorHandler = vi.fn()
  const page = mount(PageTransition, { props: { path: '/' }, global: { config: { errorHandler } } })
  try {
    await page.setProps({ path: '/about' })
    const old = page.get('.flight-sweep').element
    await page.setProps({ path: '/fleet' })
    const current = page.get('.flight-sweep').element
    old.dispatchEvent(new Event('animationcancel'))
    await page.vm.$nextTick()
    expect(page.find('.flight-sweep').exists()).toBe(true)
    current.dispatchEvent(new Event('animationend'))
    await page.vm.$nextTick()
    current.dispatchEvent(new Event('animationcancel'))
    expect(errorHandler).not.toHaveBeenCalled()
    expect(page.find('.flight-sweep').exists()).toBe(false)
  } finally { page.unmount() }
})
