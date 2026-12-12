<template>
  <AccountScene
    class="register-page"
    title="创建账户"
    code="REGISTER"
    image="/images/dockyard/hangar-medium.webp"
    mobile-image="/images/dockyard/hangar-mobile.webp"
    warm
  >
    <h2 id="register-heading">设置登录信息</h2>
    <form
      class="auth-form"
      aria-labelledby="register-heading"
      :aria-busy="isSubmitting"
      @submit.prevent="handleRegister"
    >
      <div class="form-group">
        <label for="username">用户名</label>
        <input
          id="username"
          v-model="form.username"
          name="username"
          autocomplete="username"
          :aria-invalid="errors.username ? 'true' : 'false'"
          :aria-describedby="errors.username ? 'username-error' : undefined"
          placeholder="选择一个用户名"
          required
          maxlength="30"
        />
        <span v-if="errors.username" id="username-error" role="alert">{{ errors.username }}</span>
      </div>
      <div class="form-group">
        <label for="email">邮箱</label>
        <input
          id="email"
          v-model="form.email"
          name="email"
          type="email"
          autocomplete="email"
          :aria-invalid="errors.email ? 'true' : 'false'"
          :aria-describedby="errors.email ? 'email-error' : undefined"
          placeholder="your@email.com"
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
          type="password"
          autocomplete="new-password"
          :aria-invalid="errors.password ? 'true' : 'false'"
          :aria-describedby="errors.password ? 'password-hint password-error' : 'password-hint'"
          placeholder="至少 8 位字符"
          required
          minlength="8"
        />
        <span id="password-hint" class="form-hint">请同时使用大小写字母和数字。</span>
        <span v-if="errors.password" id="password-error" role="alert">{{ errors.password }}</span>
      </div>
      <div class="form-group">
        <label for="confirmPassword">确认密码</label>
        <input
          id="confirmPassword"
          v-model="form.confirmPassword"
          name="confirmPassword"
          type="password"
          autocomplete="new-password"
          :aria-invalid="errors.confirmPassword ? 'true' : 'false'"
          :aria-describedby="errors.confirmPassword ? 'confirmPassword-error' : undefined"
          placeholder="再次输入密码"
          required
        />
        <span v-if="errors.confirmPassword" id="confirmPassword-error" role="alert">{{ errors.confirmPassword }}</span>
      </div>
      <p v-if="errorMessage" class="form-message form-message--error" role="alert">{{ errorMessage }}</p>
      <button
        type="submit"
        class="account-action form-submit"
        :disabled="isSubmitting"
        :aria-label="isSubmitting ? '正在创建账户' : '注册'"
      >
        {{ isSubmitting ? '注册中...' : '注册' }}
      </button>
    </form>
    <p class="account-alternate">
      已有账户？
      <RouterLink to="/login">立即登录</RouterLink>
    </p>
  </AccountScene>
</template>

<script setup>
import AccountScene from '@/components/common/AccountScene.vue'
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()
const form = reactive({ username: '', email: '', password: '', confirmPassword: '' })
const errors = reactive({ username: '', email: '', password: '', confirmPassword: '' })
const isSubmitting = ref(false)
const errorMessage = ref('')

async function handleRegister() {
  errorMessage.value = ''
  errors.username = ''
  errors.email = ''
  errors.password = ''
  errors.confirmPassword = ''

  if (!form.username.trim()) {
    errors.username = '请输入用户名'
    return
  }
  if (!form.email.trim()) {
    errors.email = '请输入邮箱'
    return
  }
  if (!form.password) {
    errors.password = '请输入密码'
    return
  }
  if (form.password !== form.confirmPassword) {
    errors.confirmPassword = '两次输入的密码不一致'
    return
  }
  isSubmitting.value = true
  try {
    await authStore.register({ username: form.username, email: form.email, password: form.password })
    router.push('/')
  } catch (err) {
    errorMessage.value = err.message || '注册失败，请稍后重试'
  } finally {
    isSubmitting.value = false
  }
}
</script>
