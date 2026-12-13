import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import FlightJourneyNav from '@/components/home/FlightJourneyNav.vue'

it('阅读位置独立于锚点，离屏启用标尺，减弱动态撤销脉冲', async () => {
  vi.useFakeTimers()
  const callbacks = new Map()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb) { this.cb = cb }
    observe(el) { callbacks.set(el, this.cb) }
    disconnect() {}
  })
  vi.stubGlobal('matchMedia', q => ({ matches: q.includes('961px') }))
  history.replaceState(null, '', '#crew-activities')
  document.body.innerHTML = '<section id="featured-vessel"></section>'
  const section = document.querySelector('section')
  const wrapper = mount(FlightJourneyNav, { attachTo: document.body })
  try {
    const journey = wrapper.get('.flight-journey')
    const rail = wrapper.get('.chapter-rail')
    expect(rail.get('a').attributes('tabindex')).toBe('-1')
    callbacks.get(journey.element)([{ isIntersecting: false, boundingClientRect: { bottom: -4 } }])
    callbacks.get(section)([{ target: section, isIntersecting: true }])
    await nextTick()
    expect(rail.attributes('data-visible')).toBe('true')
    expect(journey.get('[aria-current]').attributes('href')).toBe('#crew-activities')
    expect(journey.get('[data-reading="true"]').attributes('href')).toBe('#featured-vessel')
    expect(Number(journey.get('ol').element.style.getPropertyValue('--journey-progress'))).toBeCloseTo(2 / 3)
    const link = rail.get('[href="#featured-vessel"]')
    link.element.addEventListener('click', event => event.preventDefault())
    await link.trigger('click')
    expect(section.classList.contains('is-chapter-locked')).toBe(true)
    await vi.advanceTimersByTimeAsync(420)
    expect(section.classList.contains('is-chapter-locked')).toBe(false)
    await link.trigger('click')
    document.body.classList.add('reduce-motion')
    await vi.advanceTimersByTimeAsync(0)
    expect(section.classList.contains('is-chapter-locked')).toBe(false)
  } finally {
    wrapper.unmount()
    history.replaceState(null, '', '/')
    document.body.replaceChildren()
    document.body.classList.remove('reduce-motion')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
