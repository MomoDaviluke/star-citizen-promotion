<template>
  <AccountScene :title="reset ? '重置密码' : '忘记密码'" code="ACCOUNT RECOVERY"
    image="/images/voyage/port-medium.webp" mobile-image="/images/voyage/port-mobile.webp">
    <h2>{{ reset ? '设置新密码' : '找回账户' }}</h2>
    <form v-if="!done" @submit.prevent="submit">
      <div v-if="reset" class="form-group">
        <label for="new-password">新密码</label>
        <input id="new-password" v-model="value" type="password" autocomplete="new-password"
          minlength="8" maxlength="72" required pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}" />
        <p>至少 8 个字符，包含大小写字母和数字。</p>
      </div>
      <div v-else class="form-group">
        <label for="email">注册邮箱</label>
        <input id="email" v-model.trim="value" type="email" autocomplete="email" required />
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <button class="account-action" :disabled="busy">{{ reset ? '保存新密码' : '发送重置邮件' }}</button>
    </form>
    <p v-else role="status">{{ reset ? '密码已更新，请重新登录。' : '若邮箱已注册，请在 15 分钟内打开邮件中的链接。' }}</p>
    <p class="account-alternate"><RouterLink to="/login">返回登录</RouterLink></p>
  </AccountScene>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccountScene from '@/components/common/AccountScene.vue'
import authService from '@/services/authService'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const reset = route.path === '/reset-password'
const token = route.query.token
const value = ref('')
const done = ref(false)
const busy = ref(false)
const error = ref('')
if (reset && token) router.replace({ path: route.path })
async function submit() {
  if (busy.value) return
  busy.value = true
  try {
    if (reset) {
      if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('请重新申请重置链接')
      await authService.resetPassword(token, value.value)
      auth.user = null
    } else await authService.requestPasswordReset(value.value)
    value.value = ''
    done.value = true
  } catch (err) {
    error.value = err.message || '操作失败，请稍后再试'
  } finally {
    busy.value = false
  }
}
</script>
