<!--
  @file 站点设置页面
  @description 管理站点配置和系统设置
  @module views/admin/Settings
-->

<template>
  <div class="settings-admin">
    <section class="card">
      <div class="card-header">
        <h3>站点信息</h3>
        <p>以下信息通过公开设置接口提供，不会替换页面中固定的品牌文案。</p>
      </div>
      <form @submit.prevent="saveSiteSettings" class="settings-form">
        <div class="form-group">
          <label class="form-label" for="settings-siteName">站点名称</label>
          <input id="settings-siteName"
            v-model="settings.siteName" :disabled="!loaded || isSaving"
            type="text"
            class="form-input"
            placeholder="请输入站点名称"
          />
        </div>
        <div class="form-group">
          <label class="form-label" for="settings-siteDescription">站点描述</label>
          <textarea id="settings-siteDescription"
            v-model="settings.siteDescription" :disabled="!loaded || isSaving"
            class="form-input form-textarea"
            placeholder="请输入站点描述"
            rows="3"
          ></textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="settings-contactEmail">联系邮箱</label>
          <input id="settings-contactEmail"
            v-model="settings.contactEmail" :disabled="!loaded || isSaving"
            type="email"
            class="form-input"
            placeholder="请输入联系邮箱"
          />
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary" :disabled="isSaving || !loaded">
            {{ isSaving ? '保存中...' : '保存设置' }}
          </button>
          <span v-if="statusMessage" role="status" class="status-msg">{{ statusMessage }}</span>
          <button v-if="loadFailed" type="button" class="btn" @click="loadSettings">重试</button>
        </div>
      </form>
    </section>

    <section class="card">
      <div class="card-header">
        <h3>功能配置（只读）</h3>
        <p>显示前端配置默认值，暂未接入运行时开关。</p>
      </div>
      <div class="feature-toggles">
        <div class="toggle-item">
          <div class="toggle-info">
            <span id="toggle-label-ai" class="toggle-label">AI 服务</span>
            <span id="toggle-desc-ai" class="toggle-desc">启用 AI 辅助功能</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              disabled :checked="siteConfig.features.enableAI"
              aria-labelledby="toggle-label-ai"
              aria-describedby="toggle-desc-ai"
            />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="toggle-item">
          <div class="toggle-info">
            <span id="toggle-label-auth" class="toggle-label">用户认证</span>
            <span id="toggle-desc-auth" class="toggle-desc">启用用户登录注册功能</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              disabled :checked="siteConfig.features.enableAuth"
              aria-labelledby="toggle-label-auth"
              aria-describedby="toggle-desc-auth"
            />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="toggle-item">
          <div class="toggle-info">
            <span id="toggle-label-notify" class="toggle-label">实时通知</span>
            <span id="toggle-desc-notify" class="toggle-desc">启用 WebSocket 实时通知</span>
          </div>
          <label class="toggle-switch">
            <input
              type="checkbox"
              disabled :checked="siteConfig.features.enableNotifications"
              aria-labelledby="toggle-label-notify"
              aria-describedby="toggle-desc-notify"
            />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </section>

    <section class="card danger-zone">
      <div class="card-header">
        <h3>危险操作</h3>
      </div>
      <div class="danger-content">
        <div class="danger-item">
          <div class="danger-info">
            <span class="danger-label">数据库初始化检查</span>
            <span class="danger-desc">检查并补建数据表，成员表为空时填充初始数据。不会清空已有数据。</span>
          </div>
          <button class="btn btn-danger" @click="resetDatabase">
            执行初始化检查
          </button>
        </div>
        <div class="danger-item">
          <div class="danger-info">
            <span class="danger-label">清除缓存</span>
            <span class="danger-desc">仅清除当前服务进程的 HTTP 缓存，不影响 Redis 或浏览器缓存。</span>
          </div>
          <button class="btn btn-danger" @click="clearCache">
            清除缓存
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { siteConfig } from '@/config/site.config.js'
import { dataService } from '@/services'

const settings = reactive({
  siteName: '',
  siteDescription: '',
  contactEmail: ''
})

const loaded = ref(false)
const loadFailed = ref(false)
const isSaving = ref(false)
const statusMessage = ref('')

async function loadSettings() {
  loadFailed.value = false
  statusMessage.value = ''
  try {
    const response = await dataService.getSiteSettings()
    if (!response?.success || !response.data) throw new Error('设置响应异常')
    settings.siteName = response.data.siteName ?? siteConfig.siteInfo.name
    settings.siteDescription = response.data.siteDescription ?? siteConfig.siteInfo.description
    settings.contactEmail = response.data.contactEmail ?? siteConfig.siteInfo.email
    loaded.value = true
  } catch {
    loaded.value = false
    loadFailed.value = true
    statusMessage.value = isSaving.value ? '已提交，暂时无法确认保存结果。' : '加载站点信息失败。'
  }
}

async function saveSiteSettings() {
  if (!loaded.value || isSaving.value) return
  isSaving.value = true
  statusMessage.value = ''
  try {
    const payload = { ...settings }
    const response = await dataService.updateSiteSettings(payload)
    if (!response?.success) throw new Error('服务未确认更新')
    await loadSettings()
    if (loaded.value) {
      statusMessage.value = Object.keys(payload).every(key => settings[key] === payload[key])
        ? '设置已保存' : '回读结果与提交内容不一致，请核对。'
    }
  } catch (error) {
    statusMessage.value = '保存失败: ' + (error.message || '未知错误')
  } finally {
    isSaving.value = false
  }
}

async function resetDatabase() {
  if (!confirm('确定执行初始化检查吗？成员表为空时会填充初始数据。')) return
  const confirmPassword = prompt('请输入管理员密码以确认初始化检查')
  if (!confirmPassword) return

  try {
    await dataService.resetDatabase(confirmPassword)
    statusMessage.value = '数据库初始化检查已完成'
  } catch (error) {
    statusMessage.value = '初始化检查失败: ' + (error.message || '未知错误')
  }
}

async function clearCache() {
  if (!confirm('确定要清除缓存吗？')) return
  const confirmPassword = prompt('请输入您的管理员密码以确认清除缓存操作')
  if (!confirmPassword) return

  try {
    await dataService.clearCache(confirmPassword)
    statusMessage.value = '当前服务进程的 HTTP 缓存已清除'
  } catch (error) {
    statusMessage.value = '清除失败: ' + (error.message || '未知错误')
  }
}

onMounted(() => {
  loadSettings()
})
</script>

<style scoped>
.settings-admin {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.card {
  background: var(--exp-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 1.25rem;
}

.card-header {
  margin-bottom: 1.25rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--color-border);
}

.card-header h3 {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label {
  font-size: 0.85rem;
  font-weight: 500;
}

.form-input {
  padding: 0.75rem 1rem;
  background: var(--exp-paper);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-body);
  font-size: 0.95rem;
}

.form-input:focus {
  outline: none;
  border-color: var(--color-accent);
}

.form-textarea {
  resize: vertical;
  min-height: 80px;
}

.form-actions {
  margin-top: 0.5rem;
}

.feature-toggles {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--color-border);
}

.toggle-item:last-child {
  border-bottom: none;
}

.toggle-info {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.toggle-label {
  font-weight: 500;
}

.toggle-desc {
  font-size: 0.8rem;
  color: var(--color-text-dim);
}

.toggle-switch {
  flex-shrink: 0;
  position: relative;
  display: inline-block;
  width: 48px;
  height: 24px;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: default;
  inset: 0;
  background-color: rgba(95, 169, 255, 0.2);
  border-radius: 24px;
  transition: 0.3s;
}

.toggle-slider::before {
  position: absolute;
  content: "";
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background-color: var(--color-text-body);
  border-radius: 50%;
  transition: 0.3s;
}

.toggle-switch input:checked + .toggle-slider {
  background-color: var(--color-accent);
}

.toggle-switch input:checked + .toggle-slider::before {
  transform: translateX(24px);
  background-color: var(--exp-on-accent);
}

.danger-zone {
  border-color: rgba(255, 107, 107, 0.3);
}

.danger-zone .card-header h3 {
  color: var(--color-status-danger);
}

.danger-content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.danger-item {
  gap: 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem;
  background: rgba(255, 107, 107, 0.05);
  border: 1px solid rgba(255, 107, 107, 0.2);
  border-radius: 6px;
}

.danger-info {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.danger-label {
  font-weight: 500;
}

.danger-desc {
  font-size: 0.8rem;
  color: var(--color-text-dim);
}

.btn-danger {
  background: rgba(255, 107, 107, 0.15);
  border-color: var(--color-status-danger);
  color: var(--color-status-danger);
}

.btn-danger:hover {
  background: rgba(255, 107, 107, 0.25);
}

.status-msg {
  margin-left: 1rem;
  font-size: 0.85rem;
  color: var(--color-highlight);
}

@media (max-width: 560px) {
  .danger-item {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
