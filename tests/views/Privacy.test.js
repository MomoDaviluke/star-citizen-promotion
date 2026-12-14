import { mount, RouterLinkStub } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { siteConfig } from '@/config/site.config'
import Privacy from '@/views/Privacy.vue'

it('说明数据用途、留存和申请更正或删除的渠道', () => {
  const page = mount(Privacy, { global: { stubs: { RouterLink: RouterLinkStub } } })
  for (const term of ['入队申请', '账号邮箱', '64 位', 'SHA-256', '匿名', 'Web Vitals', 'Sentry', '不出售', '保留', '更正', '删除']) {
    expect(page.text()).toContain(term)
  }
  expect(page.get('a[href^="mailto:"]').attributes('href')).toBe('mailto:' + siteConfig.siteInfo.email)
  expect(page.getComponent(RouterLinkStub).props('to')).toBe('/contact')
  page.unmount()
})
