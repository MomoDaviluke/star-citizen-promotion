import { afterEach, expect, it, vi } from 'vitest'
import { installHomeMotion } from '@/motion/homeMotion'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.classList.remove('reduce-motion')
})

it('合并同帧滚动和指针更新，缩窄视口时限幅，离页取消待执行帧并移除监听', () => {
  const root = document.createElement('div')
  root.innerHTML = '<div class="journal-cover"></div><div class="hull-frame"><div class="journal-plate"></div></div>'
  const hero = root.firstElementChild
  let width = 1920
  hero.getBoundingClientRect = () => ({ top: 0, bottom: 600, height: 600, width, left: 0 })
  const media = new EventTarget()
  media.matches = true
  vi.stubGlobal('matchMedia', () => media)
  const request = vi.fn(() => 42)
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  const stop = installHomeMotion(root)
  const move = new MouseEvent('pointermove', { clientX: 1900, clientY: 100 })
  Object.defineProperty(move, 'pointerType', { value: 'mouse' })
  hero.dispatchEvent(move)
  window.dispatchEvent(new Event('scroll'))
  expect(request).toHaveBeenCalledOnce()
  request.mock.calls[0][0]()
  width = 900
  window.dispatchEvent(new Event('resize'))
  request.mock.calls[1][0]()
  const offset = parseFloat(hero.style.getPropertyValue('--look-x'))
  window.dispatchEvent(new Event('scroll'))
  stop()
  expect(cancel).toHaveBeenCalledWith(42)
  expect(hero.style.getPropertyValue('--look-x')).toBe('')
  window.dispatchEvent(new Event('resize'))
  window.dispatchEvent(new Event('scroll'))
  hero.dispatchEvent(move)
  media.dispatchEvent(new Event('change'))
  expect(request).toHaveBeenCalledTimes(3)
  expect(Math.abs(offset)).toBeLessThanOrEqual(14)
})

it('交界随滚动双向更新，省流模式清空三处进度', async () => {
  const root = document.createElement('div')
  root.innerHTML = '<div class="journal-cover"></div><div class="hull-frame"><div class="journal-plate"></div></div><nav class="flight-journey"></nav><section class="vessel-gallery"></section><section id="enlist"></section>'
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  let paint
  vi.stubGlobal('requestAnimationFrame', cb => { paint = cb; return 1 })
  const nodes = [...root.children].slice(2)
  const values = () => nodes.map((node, i) => node.style.getPropertyValue(['--journey-seam', '--deck-seam', '--enlist-seam'][i]))
  const stop = installHomeMotion(root)
  try {
    for (const top of [innerHeight, 0, innerHeight]) {
      nodes.forEach(node => { node.getBoundingClientRect = () => ({ top }) })
      window.dispatchEvent(new Event('scroll'))
      paint()
      expect(values()).toEqual(Array(3).fill(top ? '0' : '1'))
    }
    document.body.classList.add('reduce-motion')
    await Promise.resolve()
    expect(values()).toEqual(['', '', ''])
  } finally { stop() }
})
