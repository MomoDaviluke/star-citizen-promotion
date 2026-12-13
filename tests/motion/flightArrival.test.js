import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { installFlightArrival } from '@/motion/flightArrival'

let callbacks, deafen, query, root, handle
beforeEach(() => {
  callbacks = []
  query = {
    matches: false,
    addEventListener: vi.fn((_, cb) => {
      deafen = cb
    }),
    removeEventListener: vi.fn()
  }
  vi.stubGlobal('matchMedia', () => query)
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb) {
        this.cb = cb
      }
      observe(el) {
        callbacks.push(() => this.cb([{ isIntersecting: true, target: el }]))
      }
      unobserve() {}
      disconnect() {}
    }
  )
  root = document.createElement('div')
  root.innerHTML = '<h1>标题</h1><h2>章节</h2><input>'
  document.body.append(root)
  handle = { cancel: vi.fn(), finished: new Promise(() => {}) }
  for (const el of root.querySelectorAll('*')) el.animate = vi.fn(() => handle)
})
afterEach(() => {
  root.remove()
  document.body.classList.remove('reduce-motion')
  vi.unstubAllGlobals()
})
describe('航迹动效的边界', () => {
  it('机库揭幕只播放一次，减少动态或离页时取消，忽略离页后送达的观察记录', async () => {
    root.innerHTML = '<div data-flight-reveal="hull"></div><p data-flight-reveal="specs"></p>'
    const [hull, specs] = root.children
    hull.animate = vi.fn(() => handle)
    specs.animate = vi.fn(() => handle)
    const stop = installFlightArrival(root)
    callbacks[0]()
    callbacks[0]()
    expect(hull.animate).toHaveBeenCalledOnce()
    expect(hull.animate.mock.calls[0][0][0].clipPath).toMatch(/^inset/)
    document.body.classList.add('reduce-motion')
    await Promise.resolve()
    expect(handle.cancel).toHaveBeenCalledOnce()
    stop()
    callbacks[1]()
    expect(specs.animate).not.toHaveBeenCalled()
  })
  it('章节进入视口才动，不隐藏文本，不移动输入框；实时减弱动态会取消动画', () => {
    const stop = installFlightArrival(root, 'public')
    const h2 = root.querySelector('h2')
    expect(h2.animate).not.toHaveBeenCalled()
    callbacks.forEach(cb => cb())
    expect(h2.animate).toHaveBeenCalledTimes(1)
    expect(h2.animate.mock.calls[0][0][0].opacity).toBeGreaterThan(0.6)
    expect(root.querySelector('input').animate).not.toHaveBeenCalled()
    query.matches = true
    deafen()
    expect(handle.cancel).toHaveBeenCalled()
    stop()
  })
  it('初始减弱动态时页面直接可见且不注册章节观察', () => {
    query.matches = true
    const stop = installFlightArrival(root, 'public')
    expect(callbacks).toHaveLength(0)
    expect(root.querySelector('h1').style.opacity).toBe('')
    stop()
  })
  it('只让页头标记和外框轻入画，不动整页、焦点或弹窗；离开后忽略排队的回调', () => {
    root.innerHTML =
      '<div class="route-scene"><div class="route-scene__mark"></div><h1 tabindex="-1">新页</h1><div class="route-scene__frame"></div></div><div role="dialog"><h2>弹窗</h2></div><h2>下一节</h2>'
    for (const el of root.querySelectorAll('*')) el.animate = vi.fn(() => handle)
    root.querySelector('h1').focus()
    const stop = installFlightArrival(root)
    const late = callbacks.pop()
    callbacks.forEach(cb => cb())
    expect(root.querySelector('.route-scene').animate).not.toHaveBeenCalled()
    for (const el of root.querySelectorAll('.route-scene__mark,.route-scene__frame')) {
      expect(el.animate).toHaveBeenCalledOnce()
      expect(el.animate.mock.calls[0][1].duration).toBeLessThanOrEqual(400)
    }
    expect(root.querySelector('h1').animate).not.toHaveBeenCalled()
    stop()
    late()
    for (const el of root.querySelectorAll('h2')) expect(el.animate).not.toHaveBeenCalled()
  })
  it('挂载后启用省流模式也会停掉已开始的动效', async () => {
    const stop = installFlightArrival(root)
    callbacks[0]()
    document.body.classList.add('reduce-motion')
    await Promise.resolve()
    expect(handle.cancel).toHaveBeenCalled()
    callbacks[1]()
    expect(root.querySelector('h2').animate).not.toHaveBeenCalled()
    stop()
  })
})

it.each([['forward', '14px 0', '18px 0'], ['backward', '-14px 0', '-18px 0'], ['depth', '0 14px', '0 10px']])('landmarks %s', (direction, title, image) => {
  const vista = document.createElement('div')
  vista.className = 'route-scene__vista'
  vista.animate = vi.fn(() => handle)
  root.append(vista)
  const stop = installFlightArrival(root, 'public', { direction })
  callbacks.forEach(cb => cb())
  for (const [el, translate, opacity, duration] of [[root.firstChild, title, 0.78, 340], [vista, image, 0.72, 360]]) {
    const [frames, timing] = el.animate.mock.calls[0]
    expect(frames[0]).toEqual({ translate, opacity })
    expect(timing.duration).toBe(duration)
  }
  stop()
})
