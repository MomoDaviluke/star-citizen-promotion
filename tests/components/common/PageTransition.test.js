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
    await vi.advanceTimersByTimeAsync(289)
    expect(sweep().exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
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

it('航点跟随方向，只有主光刃或容器结束才卸载，后台无浮标', async () => {
  const page = mount(PageTransition, { props: { path: '/' } })
  try {
    for (const [path, label] of [['/fleet', '02//SHIP HANGAR↗'], ['/fleet/1', '02//VESSEL DOSSIER↘'], ['/about', '01//FLEET ARCHIVE↖']]) {
      await page.setProps({ path })
      await page.get('.flight-sweep__veil').trigger('animationend')
      await page.get('.flight-sweep__tag').trigger('animationcancel')
      expect(page.get('.flight-sweep__tag').text()).toBe(label)
      await page.get('.flight-sweep__beam').trigger('animationend')
      expect(page.find('.flight-sweep').exists()).toBe(false)
    }
    await page.setProps({ path: '/admin/users' })
    expect(page.find('.flight-sweep__tag').exists()).toBe(false)
  } finally { page.unmount() }
})
