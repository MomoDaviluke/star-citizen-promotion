import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia } from 'pinia'
import { nextTick } from 'vue'
import { useAuthStore } from '@/stores/auth'
import SiteHeader from '@/components/layout/SiteHeader.vue'
import SiteFooter from '@/components/layout/SiteFooter.vue'

let wrapper
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); document.body.classList.remove('reduce-motion'); document.body.innerHTML = '' })

describe('主导航', () => {
  it.each([SiteHeader, SiteFooter])('导航中的账户入口随登录状态切换', async component => {
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/:any(.*)', component: { template: '<div />' } }
    ] })
    await router.push('/')
    const pinia = createPinia()
    wrapper = mount(component, { global: { plugins: [router, pinia] } })
    expect(wrapper.get('nav a[href="/login"]').text()).toContain('登录')
    useAuthStore(pinia).user = { id: 'u1', username: 'nimi' }
    await nextTick()
    expect(wrapper.find('nav a[href="/login"]').exists()).toBe(false)
    expect(wrapper.get('nav a[href="/profile"]').text()).toBe('个人中心')
  })

  it('底部按钮、背景、同页徽标和离开导航均能收起，且不会留下悬空焦点', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/:any(.*)', component: { template: '<div />' } }
    ] })
    await router.push('/')
    wrapper = mount(SiteHeader, { attachTo: document.body, global: { plugins: [router, createPinia()] } })
    const menu = wrapper.get('.site-header__menu-btn')
    for (const selector of ['.site-header__dismiss', '.site-header__scrim', '.site-header__logo']) {
      await menu.trigger('click')
      expect(menu.attributes('aria-expanded')).toBe('true')
      await wrapper.get(selector).trigger('click')
      expect(menu.attributes('aria-expanded')).toBe('false')
      if (selector !== '.site-header__logo') expect(document.activeElement).toBe(menu.element)
    }

    const other = document.body.appendChild(document.createElement('button'))
    await menu.trigger('click')
    wrapper.get('nav a').element.focus()
    other.focus()
    await nextTick()
    expect(menu.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(other)
  })

  it('键盘开启和 Escape 关闭后归还焦点；切换页面后收起', async () => {
    const page = { template: '<div />' }
    const router = createRouter({history: createMemoryHistory(), routes: [
      {path: '/', component: page}, {path: '/:any(.*)', component: page},
    ]})
    await router.push('/')
    wrapper = mount(SiteHeader, {attachTo: document.body, global: {plugins: [router, createPinia()]}})
    const toggle = wrapper.get('.site-header__menu-btn')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await wrapper.get('nav a').trigger('keydown', {key: 'Escape'})
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle.element)
    await toggle.trigger('click')
    await router.push('/fleet')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })
})

it('光轨按激活项测量并在没有匹配时隐藏', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/:any(.*)', component: { template: '<div />' } }
  ] })
  await router.push('/')
  wrapper = mount(SiteHeader, { global: { plugins: [router, createPinia()] } })
  const rail = wrapper.get('#site-nav .site-header__rail')
  expect(rail.attributes('data-ready')).toBe('false')
  Object.defineProperties(wrapper.get('nav a[href="/fleet"]').element, {
    offsetLeft: { value: 122 }, offsetWidth: { value: 72 }
  })
  await router.push('/fleet')
  await nextTick()
  expect(rail.element.style.getPropertyValue('--rail-x')).toBe('122px')
  expect(rail.element.style.getPropertyValue('--rail-w')).toBe('72px')
  expect(rail.attributes('data-ready')).toBe('true')
  await router.push('/unknown')
  await nextTick()
  expect(rail.attributes('data-ready')).toBe('false')
})

it('仅路径变更触发有方向的光轨，减弱动态立即取消', async () => {
  vi.useFakeTimers()
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/:any(.*)', component: { template: '<div />' } }
  ] })
  await router.push('/about')
  wrapper = mount(SiteHeader, { global: { plugins: [router, createPinia()] } })
  const rail = wrapper.get('.site-header__rail')
  for (const [path, x] of [['/about', 30], ['/fleet', 150]]) {
    Object.defineProperties(wrapper.get(`nav a[href="${path}"]`).element, {
      offsetLeft: { value: x }, offsetWidth: { value: 72 }
    })
  }
  window.dispatchEvent(new Event('resize'))
  await nextTick()
  expect(rail.attributes('data-tone')).toBe('warm')
  expect(rail.attributes('data-gliding')).toBeUndefined()
  await router.push('/fleet')
  await nextTick()
  expect(rail.attributes('data-tone')).toBe('steel')
  expect(rail.attributes('data-gliding')).toBe('forward')
  await vi.advanceTimersByTimeAsync(320)
  expect(rail.attributes('data-gliding')).toBeUndefined()
  await router.push('/about')
  await nextTick()
  expect(rail.attributes('data-gliding')).toBe('backward')
  document.body.classList.add('reduce-motion')
  await nextTick()
  await nextTick()
  expect(rail.attributes('data-gliding')).toBeUndefined()
})
