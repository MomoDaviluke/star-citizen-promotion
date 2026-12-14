import { expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ResetPassword from '@/views/ResetPassword.vue'
import authService from '@/services/authService'

vi.mock('@/services/authService', () => {
  const authService = { requestPasswordReset: vi.fn(), resetPassword: vi.fn() }
  return { default: authService, authService }
})

async function open(path) {
  const router = createRouter({ history: createMemoryHistory(), routes: ['/forgot-password', '/reset-password', '/login']
    .map(path => ({ path, component: ResetPassword })) })
  await router.push(path)
  const wrapper = mount(ResetPassword, { global: { plugins: [createPinia(), router] } })
  return { wrapper, router }
}
it('通过注册邮箱请求重置', async () => {
  const { wrapper } = await open('/forgot-password')
  await wrapper.get('input').setValue('test@example.org')
  await wrapper.get('form').trigger('submit')
  expect(authService.requestPasswordReset).toHaveBeenCalledWith('test@example.org')
  expect(wrapper.text()).toContain('15 分钟')
})
it('从地址栏移除令牌并提交新密码', async () => {
  const token = 'c'.repeat(64)
  const { wrapper, router } = await open('/reset-password?token=' + token)
  await flushPromises()
  expect(router.currentRoute.value.query.token).toBeUndefined()
  await wrapper.get('input').setValue('NewPass123')
  await wrapper.get('form').trigger('submit')
  expect(authService.resetPassword).toHaveBeenCalledWith(token, 'NewPass123')
  expect(wrapper.text()).toContain('密码已更新')
})
