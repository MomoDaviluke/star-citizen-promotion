<template>
  <AccountScene
    class="login-page"
    title="登录"
    code="SIGN IN"
    image="/images/voyage/port-medium.webp"
    mobile-image="/images/voyage/port-mobile.webp"
  >
    <h2 id="login-heading">欢迎回来</h2>
    <form
      aria-labelledby="login-heading"
      class="login-form"
      :aria-busy="isSubmitting"
      @submit.prevent="handleLogin"
    >
      <div class="form-group">
        <label for="email">邮箱</label>
        <input
          id="email"
          v-model="form.email"
          name="email"
          autocomplete="username"
          type="email"
          :aria-invalid="errors.email ? 'true' : 'false'"
          :aria-describedby="errors.email ? 'email-error' : undefined"
          placeholder="请输入邮箱"
          required
        />
        <span v-if="errors.email" id="email-error" role="alert">{{ errors.email }}</span>
      </div>
      <div class="form-group">
        <label for="password">密码</label>
        <input
          id="password"
          v-model="form.password"
          name="password"
          autocomplete="current-password"
          type="password"
          :aria-invalid="errors.password ? 'true' : 'false'"
          :aria-describedby="errors.password ? 'password-error' : undefined"
          placeholder="请输入密码"
          required
        />
        <span v-if="errors.password" id="password-error" role="alert">{{ errors.password }}</span>
      </div>
      <p v-if="loginError" class="form-message login-alert" role="alert">{{ loginError }}</p>
      <button
        type="submit"
        class="account-action login-submit"
        :disabled="isSubmitting"
        :aria-label="isSubmitting ? '正在验证登录信息' : '登录'"
      >
        {{ isSubmitting ? '验证中...' : '登录' }}
        <span v-if="!isSubmitting" aria-hidden="true">→</span>
      </button>
      <p>忘记密码？请联系舰队管理员协助重置。</p>
    </form>
    <p class="account-alternate">
      还没有账户？
      <RouterLink to="/register">立即注册</RouterLink>
    </p>
  </AccountScene>
</template>

<script setup>
import AccountScene from '@/components/common/AccountScene.vue'
import { ref, reactive } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { trackEvent } from '@/services/analyticsService'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const form = reactive({
  email: '',
  password: ''
})

const errors = reactive({
  email: '',
  password: ''
})

const isSubmitting = ref(false)
const loginError = ref('')

/**
 * 校验登录后的跳转目标，防止 Open Redirect 攻击
 * @description 仅允许以 / 开头的站内相对路径，拒绝 // 协议头、javascript: 等危险值
 * @param {unknown} path - 路由查询参数中的 redirect
 * @returns {boolean}
 */
function isSafeRedirect(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.includes(':')
}

async function handleLogin() {
  errors.email = ''
  errors.password = ''
  loginError.value = ''

  if (!form.email) {
    errors.email = '请输入邮箱'
    return
  }
  if (!form.password) {
    errors.password = '请输入密码'
    return
  }

  isSubmitting.value = true

  try {
    await authStore.login({
      email: form.email,
      password: form.password
    })

    // 转化埋点：登录成功
    trackEvent('login_success')

    // 对 redirect 参数做白名单校验，防止 Open Redirect
    const redirect = isSafeRedirect(route.query.redirect) ? route.query.redirect : '/'
    await router.push(redirect)
  } catch (error) {
    loginError.value = error.message || '登录失败，请稍后重试'
  } finally {
    isSubmitting.value = false
  }
}
</script>
