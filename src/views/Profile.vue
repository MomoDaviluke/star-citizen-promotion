<template>
  <AccountScene
    title="个人中心"
    code="PROFILE"
    image="/images/voyage/training.webp"
    mobile-image="/images/voyage/training-small.webp"
    wide
  >
    <div class="profile-grid">
      <section class="profile-card">
        <h2 id="profile-heading"><span aria-hidden="true">01</span>基本信息</h2>
        <form
          class="profile-form"
          aria-labelledby="profile-heading"
          :aria-busy="isUpdating"
          @submit.prevent="updateProfile"
          @input="profileStatus = ''; profileError = ''"
        >
          <div class="form-group">
            <label class="form-label" for="profile-username">用户名</label>
            <input
              id="profile-username"
              v-model="profile.username"
              type="text"
              placeholder="请输入用户名"
              required
              minlength="3"
              maxlength="20"
              :disabled="isUpdating"
            />
          </div>
          <div class="form-group">
            <label class="form-label" for="profile-email">邮箱</label>
            <input
              id="profile-email"
              aria-describedby="profile-email-hint"
              v-model="profile.email"
              type="email"
              disabled
            />
            <span id="profile-email-hint" class="form-hint">邮箱不可修改</span>
          </div>
          <div class="form-group">
            <label class="form-label" for="profile-avatar">头像 URL</label>
            <input
              id="profile-avatar"
              v-model="profile.avatar"
              type="url"
              placeholder="请输入头像图片地址"
              :disabled="isUpdating"
              aria-describedby="avatar-hint"
            />
            <span id="avatar-hint" class="form-hint">
              {{ authStore.userAvatar ? '清空地址并保存即可移除头像' : '选填，不设置头像可留空' }}
            </span>
          </div>
          <p v-if="profileError" class="form-error-inline" role="alert">{{ profileError }}</p>
          <p v-else-if="profileStatus" class="form-hint" role="status">{{ profileStatus }}</p>
          <div class="form-actions">
            <button type="submit" class="account-action" :disabled="isUpdating">
              {{ isUpdating ? '保存中...' : '保存修改' }}
            </button>
          </div>
        </form>
      </section>

      <section class="security-card">
        <h2 id="security-heading"><span aria-hidden="true">02</span>安全设置</h2>
        <form
          class="security-form"
          aria-labelledby="security-heading"
          :aria-busy="isChangingPassword"
          @submit.prevent="changePassword"
          @input="passwordSaved = false; passwordError = ''"
        >
          <div class="form-group">
            <label class="form-label" for="current-password">当前密码</label>
            <input
              id="current-password"
              autocomplete="current-password"
              required
              :disabled="isChangingPassword"
              v-model="passwordForm.currentPassword"
              type="password"
              placeholder="请输入当前密码"
            />
          </div>
          <div class="form-group">
            <label class="form-label" for="new-password">新密码</label>
            <input
              id="new-password"
              aria-describedby="new-password-hint"
              autocomplete="new-password"
              required
              minlength="8"
              :disabled="isChangingPassword"
              v-model="passwordForm.newPassword"
              type="password"
              placeholder="请输入新密码"
            />
            <span id="new-password-hint" class="form-hint">至少 8 个字符，包含大小写字母和数字</span>
          </div>
          <div class="form-group">
            <label class="form-label" for="confirm-password">确认新密码</label>
            <input
              id="confirm-password"
              autocomplete="new-password"
              required
              :disabled="isChangingPassword"
              v-model="passwordForm.confirmPassword"
              type="password"
              placeholder="请再次输入新密码"
            />
          </div>
          <Transition name="fade">
            <p v-if="passwordError" class="form-error-inline" role="alert">{{ passwordError }}</p>
          </Transition>
          <p v-if="passwordSaved" class="form-hint" role="status">密码已修改</p>
          <div class="form-actions">
            <button type="submit" class="account-action" :disabled="isChangingPassword">
              {{ isChangingPassword ? '修改中...' : '修改密码' }}
            </button>
          </div>
        </form>
      </section>
      <section class="security-card devices">
        <h2><span aria-hidden="true">03</span>登录设备</h2>
        <p v-if="deviceError" role="alert">{{ deviceError }}</p>
        <div v-for="device in devices" :key="device.id">
          <strong>{{ device.userAgentSummary }}</strong>
          <span v-if="device.isCurrent">当前设备</span>
          <button v-else type="button" class="account-action" @click="revoke(device.id)">退出该设备</button>
          <small v-if="device.lastActiveAt">最近活动 {{ new Date(device.lastActiveAt).toLocaleString('zh-CN') }}</small>
        </div>
      </section>
    </div>
    <div class="profile-logout">
      <p>退出后，需要重新登录才能管理个人资料。</p>
      <button type="button" @click="handleLogout">退出登录</button>
    </div>
  </AccountScene>
</template>

<script setup>
/**
 * 个人中心视图组件逻辑
 * @description 用户资料管理、密码修改和账户安全操作
 * @summary 提供用户基本信息编辑、密码修改和退出登录功能
 */

import { ref, reactive, onMounted } from 'vue'
import AccountScene from '@/components/common/AccountScene.vue'
import { authService } from '@/services'
import { useAuthStore } from '@/stores/auth'

/** 认证状态仓库 */
const authStore = useAuthStore()
const devices = ref([])
const deviceError = ref('')
async function loadDevices() {
  deviceError.value = ''
  try {
    devices.value = await authService.getSessions()
  } catch {
    deviceError.value = '设备列表加载失败'
  }
}
async function revoke(id) {
  try {
    await authService.revokeSession(id)
    await loadDevices()
  } catch {
    deviceError.value = '退出设备失败，请刷新后重试'
  }
}
onMounted(loadDevices)

/**
 * 用户资料表单数据
 * @property {string} username - 用户名
 * @property {string} email - 邮箱（只读）
 * @property {string} avatar - 头像 URL
 */
const profile = reactive({
  username: '',
  email: '',
  avatar: ''
})

/**
 * 密码修改表单数据
 * @property {string} currentPassword - 当前密码
 * @property {string} newPassword - 新密码
 * @property {string} confirmPassword - 确认新密码
 */
const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})

/** 是否正在更新资料 */
const isUpdating = ref(false)
const profileError = ref('')
const profileStatus = ref('')
/** 是否正在修改密码 */
const isChangingPassword = ref(false)
/** 密码表单内联错误消息 */
const passwordError = ref('')
const passwordSaved = ref(false)

// 路由已等待认证初始化，只在进入页面和保存成功后回填，避免覆盖未保存的草稿。
function loadProfile() {
  profile.username = authStore.userName
  profile.email = authStore.user?.email || ''
  profile.avatar = authStore.userAvatar
}
loadProfile()

function formError(error, fallback) {
  if (error?.status >= 500) return fallback
  if (error?.status === 401 && error.message !== '当前密码错误') return '登录已失效，请重新登录后重试'
  return error?.data?.errors?.[0]?.msg || error?.message || fallback
}

/**
 * 更新用户资料
 * @description 提交用户名和头像修改请求
 * @async
 */
async function updateProfile() {
  if (isUpdating.value) return
  profileError.value = ''
  profileStatus.value = ''
  const username = profile.username.trim()
  const avatar = profile.avatar.trim()
  const updates = {}
  if (username !== authStore.userName) updates.username = username
  if (avatar !== authStore.userAvatar) updates.avatar = avatar || null
  if (!Object.keys(updates).length) {
    profileStatus.value = '资料没有变化'
    return
  }
  isUpdating.value = true
  try {
    await authStore.updateProfile(updates)
    loadProfile()
    profileStatus.value = '资料已保存'
  } catch (error) {
    profileError.value = formError(error, '资料保存失败，请稍后重试')
  } finally {
    isUpdating.value = false
  }
}

/**
 * 修改用户密码
 * @description 验证新密码一致性后提交密码修改请求
 * @async
 */
async function changePassword() {
  if (isChangingPassword.value) return
  passwordSaved.value = false
  // 验证两次输入的新密码是否一致
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    passwordError.value = '两次输入的密码不一致'
    return
  }
  passwordError.value = ''

  isChangingPassword.value = true
  try {
    await authService.changePassword({
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword
    })
    // 密码修改成功后清空表单
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    passwordSaved.value = true
    await loadDevices()
  } catch (error) {
    passwordError.value = formError(error, '密码修改失败，请稍后重试')
  } finally {
    isChangingPassword.value = false
  }
}

/**
 * 处理用户登出
 * @description 清除认证状态并重定向到首页
 */
function handleLogout() {
  authService.logout()
  window.location.href = '/'
}

</script>

<style scoped>
.profile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(2rem, 7vw, 7rem);
}
.devices { grid-column: 1 / -1; }
.devices > div { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: .5rem; padding-block: .75rem; }
.devices small { grid-column: 1 / -1; }
.profile-grid section { display: grid; grid-template-rows: auto 1fr; min-width: 0; }
.profile-grid h2 span {
  display: inline-block;
  vertical-align: middle;
  color: var(--accent);
  border-right: 1px solid var(--rule);
  padding-right: .8rem;
  margin-right: .8rem;
  font: 600 .85rem/1.3 var(--font-data, monospace);
  letter-spacing: .06em;
}
.profile-grid form { grid-template-rows: auto auto auto 1fr; }
.form-actions { align-self: end; }
.profile-logout {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: .8rem;
  padding-top: 1.25rem;
  margin-top: 2rem;
  border-top: 1px solid var(--rule);
  color: var(--muted);
  font-size: .92rem;
}
.profile-logout button {
  min-height: 46px;
  color: var(--ink);
  padding: .6rem 1.25rem;
  border: 1px solid var(--muted);
  font: inherit;
  font-weight: 630;
}
.profile-logout button:hover { background: #fff; }
@media (max-width: 760px) {
  .profile-grid { grid-template-columns: minmax(0, 1fr); }
  .security-card { border-top: 1px solid var(--rule); padding-top: 1.75rem; }
  .form-actions button, .profile-logout button { width: 100%; }
}
</style>
