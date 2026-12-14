/**
 * @file 个人中心视图测试（M4-II 补测重写）
 * @description 覆盖资料加载（authStore → 表单回填）、资料更新、密码修改（一致/不一致分支、
 *              成功后表单清空）、登出跳转。
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'

const pushMock = vi.fn()
const testRouter = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: { template: '<div>Home</div>' } },
    { path: '/profile', name: 'profile', component: { template: '<div>Profile</div>' } }
  ]
})
testRouter.push = pushMock

const authServiceMock = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  getSessions: vi.fn(async () => [{ id: 'a', isCurrent: true }, { id: 'b', userAgentSummary: 'Chrome' }]),
  revokeSession: vi.fn(),
  logout: vi.fn()
}))

// Profile.vue 从聚合入口 '@/services' 导入 authService
vi.mock('@/services', () => ({
  authService: authServiceMock
}))

vi.mock('@/services/authService', () => ({
  authService: authServiceMock
}))

import { useAuthStore } from '@/stores/auth'
import Profile from '@/views/Profile.vue'

async function mountProfile() {
  const wrapper = mount(Profile, {
    global: {
      plugins: [testRouter],
      stubs: { RouterLink: true }
    }
  })
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('Profile 视图', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    useAuthStore().user = { id: 'u1', username: 'nimi', email: 'nimi@example.com', avatar: 'https://a.png' }
    // jsdom 无原生 location.href 赋值行为
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { href: 'http://localhost/' }
    })
  })

  it('仅可踢出其他设备', async () => {
    const wrapper = await mountProfile()
    expect(wrapper.text()).toContain('当前设备')
    expect(wrapper.findAll('.devices button')).toHaveLength(1)
    await wrapper.get('.devices button').trigger('click')
    expect(authServiceMock.revokeSession).toHaveBeenCalledWith('b')
  })

  it('挂载时从 authStore 回填资料表单', async () => {
    const wrapper = await mountProfile()
    expect(wrapper.vm.profile.username).toBe('nimi')
    expect(wrapper.vm.profile.email).toBe('nimi@example.com')
    expect(wrapper.vm.profile.avatar).toBe('https://a.png')
  })

  it('authStore 无用户时表单保持空值不崩溃', async () => {
    useAuthStore().user = null
    const wrapper = await mountProfile()
    expect(wrapper.vm.profile.username).toBe('')
  })

  it('updateProfile 提交用户名与头像', async () => {
    const wrapper = await mountProfile()
    wrapper.vm.profile.username = 'nimi-2'
    wrapper.vm.profile.avatar = 'https://b.png'
    authServiceMock.updateProfile.mockResolvedValueOnce({ username: 'nimi-2', avatar: 'https://b.png' })

    await wrapper.find('form.profile-form').trigger('submit.prevent')
    await flushPromises()

    expect(authServiceMock.updateProfile).toHaveBeenCalledWith({
      username: 'nimi-2',
      avatar: 'https://b.png'
    })
    expect(wrapper.vm.isUpdating).toBe(false)
    expect(useAuthStore().userName).toBe('nimi-2')
    expect(useAuthStore().userAvatar).toBe('https://b.png')
  })

  it.each([null, undefined, 'https://a.png'])('只改用户名时不提交未变的头像（%s）', async avatar => {
    useAuthStore().user.avatar = avatar
    const wrapper = await mountProfile()
    authServiceMock.updateProfile.mockResolvedValueOnce({ username: 'newname', avatar })
    await wrapper.get('.profile-form input[type="text"]').setValue(' newname ')
    await wrapper.get('.profile-form').trigger('submit')
    await flushPromises()
    expect(authServiceMock.updateProfile).toHaveBeenCalledWith({ username: 'newname' })
    expect(useAuthStore().userName).toBe('newname')
    expect(wrapper.get('.profile-form input[type="text"]').element.value).toBe('newname')
    expect(wrapper.get('.profile-form [role="status"]').text()).toContain('已保存')
  })

  it('清空已保存的头像时明确提交 null，更新后再次保存不重复清除', async () => {
    const wrapper = await mountProfile()
    expect(wrapper.get('.profile-form').text()).toContain('移除头像')
    authServiceMock.updateProfile.mockResolvedValueOnce({ avatar: null })
    await wrapper.get('.profile-form input[type="url"]').setValue('')
    await wrapper.get('.profile-form').trigger('submit')
    await flushPromises()
    expect(authServiceMock.updateProfile).toHaveBeenCalledWith({ avatar: null })
    expect(useAuthStore().user.avatar).toBeNull()
    await wrapper.get('.profile-form').trigger('submit')
    expect(authServiceMock.updateProfile).toHaveBeenCalledTimes(1)
  })

  it('资料保存失败提示原因、保留草稿，重试成功后清除错误', async () => {
    const wrapper = await mountProfile()
    await wrapper.get('.profile-form input[type="text"]').setValue('newname')
    authServiceMock.updateProfile.mockRejectedValueOnce(new Error('用户名已被使用'))
    await wrapper.get('.profile-form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.profile-form [role="alert"]').text()).toContain('用户名已被使用')
    expect(useAuthStore().userName).toBe('nimi')
    expect(wrapper.vm.profile.username).toBe('newname')
    expect(wrapper.vm.isUpdating).toBe(false)
    authServiceMock.updateProfile.mockResolvedValueOnce({ username: 'newname' })
    await wrapper.get('.profile-form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.profile-form [role="alert"]').exists()).toBe(false)
    expect(useAuthStore().userName).toBe('newname')
  })

  it('资料验证失败展示字段提示，不直接展示整个错误对象', async () => {
    const wrapper = await mountProfile()
    await wrapper.get('.profile-form input[type="url"]').setValue('abc')
    authServiceMock.updateProfile.mockRejectedValueOnce(Object.assign(new Error('输入验证失败'), {
      status: 400, data: { errors: [{ msg: '头像必须是有效的 URL', value: 'abc' }] }
    }))
    await wrapper.get('.profile-form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.profile-form [role="alert"]').text()).toContain('头像必须是有效的 URL')
  })

  it('changePassword 两次输入不一致时提示且不提交', async () => {
    const wrapper = await mountProfile()
    // passwordForm 是 reactive：整体赋值无效，必须逐字段写（setup 绑定单向）
    wrapper.vm.passwordForm.currentPassword = 'old'
    wrapper.vm.passwordForm.newPassword = 'abc12345'
    wrapper.vm.passwordForm.confirmPassword = 'abc99999'

    await wrapper.find('form.security-form').trigger('submit.prevent')
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.passwordError).toBe('两次输入的密码不一致')
    expect(authServiceMock.changePassword).not.toHaveBeenCalled()
  })

  it('changePassword 成功后清空三字段', async () => {
    const wrapper = await mountProfile()
    wrapper.vm.passwordForm.currentPassword = 'old'
    wrapper.vm.passwordForm.newPassword = 'abc12345'
    wrapper.vm.passwordForm.confirmPassword = 'abc12345'
    authServiceMock.changePassword.mockResolvedValueOnce({})

    await wrapper.find('form.security-form').trigger('submit.prevent')
    await wrapper.vm.$nextTick()

    expect(authServiceMock.changePassword).toHaveBeenCalledWith({
      currentPassword: 'old',
      newPassword: 'abc12345'
    })
    expect(wrapper.vm.passwordForm).toEqual({ currentPassword: '', newPassword: '', confirmPassword: '' })
    expect(wrapper.vm.passwordError).toBe('')
    expect(wrapper.vm.isChangingPassword).toBe(false)
    expect(wrapper.get('.security-form [role="status"]').text()).toContain('已修改')
  })

  it('changePassword 失败不抛出且表单不清空', async () => {
    const wrapper = await mountProfile()
    wrapper.vm.passwordForm.currentPassword = 'old'
    wrapper.vm.passwordForm.newPassword = 'abc12345'
    wrapper.vm.passwordForm.confirmPassword = 'abc12345'
    authServiceMock.changePassword.mockRejectedValueOnce(new Error('当前密码错误'))

    await wrapper.find('form.security-form').trigger('submit.prevent')
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.passwordForm.currentPassword).toBe('old') // 未清空
    expect(wrapper.vm.isChangingPassword).toBe(false)
    expect(wrapper.get('.security-form [role="alert"]').text()).toContain('当前密码错误')
  })

  it('handleLogout 调用登出并跳转首页', async () => {
    const wrapper = await mountProfile()
    wrapper.vm.handleLogout()
    expect(authServiceMock.logout).toHaveBeenCalledTimes(1)
    expect(window.location.href).toBe('/')
  })
})
