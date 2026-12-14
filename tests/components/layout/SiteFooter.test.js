import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import SiteFooter from '@/components/layout/SiteFooter.vue'
import { siteConfig } from '@/config/site.config.js'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAuthenticated: false }) }))
vi.mock('@/config/site.config.js', () => ({
  siteConfig: { siteInfo: { discord: 'https://example.org', icp: '' }, contact: { socialLinks: [] } }
}))

describe('SiteFooter', () => {
  it.each(['', '测试ICP备123号'])('安全打开外链并按配置展示备案号 %s', icp => {
    siteConfig.siteInfo.icp = icp
    siteConfig.siteInfo.qqGroup = icp ? '123' : ''
    siteConfig.contact.socialLinks = [{ platform: 'bilibili', url: icp ? 'https://bilibili.com' : '' }]
    const wrapper = mount(SiteFooter, { global: { stubs: { RouterLink: true } } })
    const links = wrapper.findAll('a')
    expect(links.map(link => link.attributes('href'))).toEqual(icp
      ? ['https://example.org', 'https://qm.qq.com/cgi-bin/qm/qr?k=123', 'https://bilibili.com']
      : ['https://example.org'])
    for (const link of links) {
      expect(link.attributes()).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' })
    }
    expect(wrapper.find('.site-footer__icp').exists()).toBe(Boolean(icp))
    if (icp) expect(wrapper.text()).toContain(icp)
    else expect(wrapper.text()).not.toMatch(/备案|ICP/)
    wrapper.unmount()
  })
})
