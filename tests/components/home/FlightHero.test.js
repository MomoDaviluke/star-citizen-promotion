import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import HeroSection from '@/components/home/HeroSection.vue'
const render = () =>
  mount(HeroSection, {
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot/></a>' } } }
  })
async function loadRequestedPhoto(w) {
  await w.get('picture[aria-hidden="true"] img').trigger('load')
  await flushPromises()
}
describe('航行志封面', () => {
  it('上一张从左进入，切图等待换景动画而不等待指针过渡', async () => {
    const w = render()
    await w.get('[aria-label="上一张场景"]').trigger('click')
    const frame = w.get('.is-incoming')
    expect(frame.classes()).toContain('from-previous')
    let finish
    frame.element.getAnimations = () => [
      { finished: Promise.resolve() },
      { animationName: 'dissolve-v-test', finished: new Promise(resolve => { finish = resolve }) }
    ]
    await loadRequestedPhoto(w)
    expect(w.get('.scene-name').text()).toContain('轨道晨曦')
    finish()
    await flushPromises()
    expect(w.get('.scene-name').text()).toContain('机库暮光')
    await w.get('[aria-label="下一张场景"]').trigger('click')
    expect(w.get('.is-incoming').classes()).not.toContain('from-previous')
  })
  it('首屏只加载一张响应式场景配图，不伪装实拍或依赖画布', () => {
    const w = render()
    expect(w.get('h1').text()).toContain('下一次出航')
    expect(w.find('.journal-cover__copy img').exists()).toBe(false)
    expect(w.find('video,canvas,.flight-console').exists()).toBe(false)
    expect(w.get('figcaption').text()).toContain('场景配图')
    expect(w.get('img').attributes('fetchpriority')).toBe('high')
    expect(w.get('picture source').attributes('srcset')).toContain('expedition-mobile')
  })
  it('手动换景循环，图、替代文本和读屏说明同步，不影响加入入口', async () => {
    const w = render()
    const next = w.get('button[aria-label="下一张场景"]')
    const previous = w.get('button[aria-label="上一张场景"]')
    const caption = w.get('figcaption [aria-live="polite"]')
    const firstAlt = w.get('img').attributes('alt')
    expect(w.findAll('picture img')).toHaveLength(1)
    expect(caption.text()).toContain('轨道晨曦')
    await next.trigger('click')
    await loadRequestedPhoto(w)
    expect(w.get('img').attributes('src')).toContain('port-wide')
    expect(w.get('picture source').attributes('srcset')).toContain('port-mobile')
    expect(w.get('img').attributes('alt')).not.toBe(firstAlt)
    expect(caption.text()).toContain('港区远眺')
    await next.trigger('click')
    await loadRequestedPhoto(w)
    expect(w.get('img').attributes('src')).toContain('hangar-wide')
    expect(caption.text()).toContain('机库暮光')
    await next.trigger('click')
    await loadRequestedPhoto(w)
    expect(w.get('img').attributes('alt')).toBe(firstAlt)
    await previous.trigger('click')
    await loadRequestedPhoto(w)
    expect(caption.text()).toContain('机库暮光')
    expect(w.get('a[href="/join"]').text()).toContain('申请加入')
  })
  it('换景慢或失败时保留当前画面，不提前朗读下一张；重试成功后释放旧图', async () => {
    const w = render()
    const next = w.get('[aria-label="下一张场景"]')
    const caption = w.get('[aria-live="polite"]')
    await next.trigger('click')
    expect(w.get('picture:not([aria-hidden]) img').attributes('src')).toContain('expedition')
    expect(caption.text()).toContain('轨道晨曦')
    expect(caption.attributes('aria-busy')).toBe('true')
    await w.get('picture[aria-hidden] img').trigger('error')
    expect(w.findAll('picture')).toHaveLength(1)
    expect(caption.text()).toContain('加载失败')
    await next.trigger('click')
    await loadRequestedPhoto(w)
    expect(caption.text()).toContain('港区远眺')
    expect(w.findAll('picture')).toHaveLength(1)
  })
  it('连按只接受最新请求，返回原图会取消换景', async () => {
    const w = render()
    const next = w.get('[aria-label="下一张场景"]')
    const previous = w.get('[aria-label="上一张场景"]')
    await next.trigger('click')
    const slow = w.get('picture[aria-hidden] img')
    let finish
    slow.element.decode = () =>
      new Promise(resolve => {
        finish = resolve
      })
    await slow.trigger('load')
    await next.trigger('click')
    finish()
    await flushPromises()
    expect(w.get('figcaption').text()).toContain('轨道晨曦')
    await loadRequestedPhoto(w)
    expect(w.get('figcaption').text()).toContain('机库暮光')
    await previous.trigger('click')
    await next.trigger('click')
    expect(w.findAll('picture')).toHaveLength(1)
    expect(w.get('img').attributes('src')).toContain('hangar')
  })
  it('申请和活动都是常规链接，不依赖动效', () => {
    const w = render()
    expect(w.get('a[href="/join"]').text()).toContain('申请加入')
    expect(w.get('a[href="/projects"]').text()).toContain('看看舰队活动')
  })
})
