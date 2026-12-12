/**
 * @file 首页视图测试
 * @description 覆盖组件渲染、英雄区域、核心数据、舰队预览
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('vue-router', () => ({
  RouterLink: {
    name: 'RouterLink',
    template: '<a class="mock-router-link" :href="to" @click.prevent><slot /></a>',
    props: ['to']
  },
  RouterView: {
    name: 'RouterView',
    template: '<div><slot /></div>'
  },
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    currentRoute: { value: { path: '/' } }
  })),
  useRoute: vi.fn(() => ({
    path: '/',
    params: {},
    query: {}
  }))
}))

vi.mock('@/services/analyticsService', () => ({ trackEvent: vi.fn() }))

// 首页渲染独立于招募官会话测试。
vi.mock('@/components/ai/RecruiterTerminal.vue', () => ({
  default: {
    name: 'RecruiterTerminal',
    template: '<div class="mock-recruiter-terminal" />',
    props: ['isOpen']
  }
}))

import Home from '@/views/Home.vue'
import { trackEvent } from '@/services/analyticsService'
import { useHomeStore } from '@/stores/homeStore'
import { trainingExcerpt, trainingProject } from '@/data/projectCatalog'

describe('Home.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('先看到玩家组织，再读实际训练项目，最后看舰船', () => {
    const w = mount(Home)
    expect(w.get('.hero-section h1').text()).toContain('下一次出航')
    expect(w.get('.home').element.children[1].id).toBe('crew-activities')
    expect(w.get('.home').element.children[2].id).toBe('featured-vessel')
    expect(w.get('#crew-activities').text()).toContain(trainingExcerpt)
    expect(w.get('#crew-activities').text()).toContain(trainingProject.name)
    expect(w.get('#featured-vessel h2').text()).toContain('400i')
    expect(w.find('.flight-console,.fleet-grid').exists()).toBe(false)
  })
  it('航线按阅读顺序连到四个真实且可聚焦的章节，保留封面的活动入口', () => {
    const w = mount(Home)
    const links = w.get('nav[aria-label="本页航线"]').findAll('a')
    expect(links.map(link => [link.text(), link.attributes('href')])).toEqual([
      ['启航', '#flight-launch'],
      ['新人训练', '#crew-activities'],
      ['舰船图鉴', '#featured-vessel'],
      ['加入舰队', '#enlist']
    ])
    const targets = links.map(link => {
      const id = link.attributes('href')
      expect(w.findAll(id)).toHaveLength(1)
      const target = w.get(id)
      expect(target.attributes('tabindex')).toBe('-1')
      expect(target.get('h1,h2').attributes('id')).toBe(target.attributes('aria-labelledby'))
      return target.element
    })
    expect(targets).toEqual(w.findAll('.home section[tabindex="-1"]').map(node => node.element))
    expect(w.get('.hero-section .log-link').attributes('href')).toBe('#crew-activities')
    expect(w.find('.hero-section a[href="/projects"]').exists()).toBe(true)
  })

  it('招募段仍可申请和查询，只有申请按钮上报原有埋点', async () => {
    const w = mount(Home)
    const enroll = w.get('#enlist')
    expect(enroll.get('a[href="/application-status"]').text()).toContain('查询申请进度')
    expect(trackEvent).not.toHaveBeenCalled()
    await enroll.get('a[href="/join"]').trigger('click')
    expect(trackEvent).toHaveBeenCalledExactlyOnceWith('application_form_start', { source: 'home_cta' })
  })

  it('展舰用同一份舰档中的图、参数和确切详情路由', () => {
    const w = mount(Home)
    expect(w.get('#featured-vessel img').attributes('src')).toBe('/images/ships/400i.webp')
    expect(w.get('#featured-vessel').text()).toContain('36.0 m')
    expect(w.get('a[href="/fleet/400i"]').text()).toContain('舰船档案')
    for (const path of ['/fleet', '/fleet/arrow', '/fleet/avenger-stalker'])
      expect(w.find('a[href="' + path + '"]').exists()).toBe(true)
  })
  it('行动、成员、申请和查询均有真实目的地；保留首页数据与火星来源', () => {
    const w = mount(Home)
    for (const path of ['/projects', '/calendar', '/members', '/join', '/application-status'])
      expect(w.find('a[href="' + path + '"]').exists()).toBe(true)
    expect(w.findAll('.key-number')).toHaveLength(0)
    expect(w.text()).toContain('NASA / JPL-Caltech')
    expect(w.findAll('h1')).toHaveLength(1)
  })
  it('只显示服务端提供的有效统计数（包括零）', async () => {
    const w = mount(Home)
    const store = useHomeStore()
    store.stats = { summary: { activeMembers: 13, activePilots: 0, totalMissions: null } }
    await w.vm.$nextTick()
    expect(w.findAll('.key-number')).toHaveLength(2)
    expect(w.get('.key-numbers').text()).toContain('13')
    expect(w.get('.key-numbers').text()).toContain('活跃飞行员0')
  })
})
