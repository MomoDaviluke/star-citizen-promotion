<!--
  @file 加入我们视图组件
  @description Cinematic Sci-Fi — 入队申请表单
  @version 10.0 - Cinematic Sci-Fi Spectacle
-->

<template>
  <div class="application-view join-page">

    <RouteScene
      heading-id="join-title"
      title="加入我们"
      eyebrow="第四舰队招募"
      code="RECRUITMENT"
      summary="初次跟队，只需填写游戏名和邮箱。"
      image="/images/sc/briefing-1280.webp"
      mobile-image="/images/sc/briefing-640.webp"
      tone="warm"
    >
      <div class="join-entry">
        <a class="join-jump" href="#join-application">开始填写 <span aria-hidden="true">↓</span></a>
        <RouterLink class="join-lookup" to="/application-status">查询进度</RouterLink>
      </div>
    </RouteScene>

    <section id="join-application" class="join-content" aria-label="入队申请" tabindex="-1">
      <div class="application-wrap">
        <div class="join-grid">
          <!-- Requirements Sidebar -->
          <aside class="join-sidebar">
            <!-- Requirements Card -->
            <div class="application-panel">
              <div class="application-panel__body">
                <h2 class="application-panel__title">招募要求</h2>
                <ul class="requirements-list">
                  <li v-for="req in requirements" :key="req" class="requirements-item">
                    <svg class="requirements-check" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
                    <span>{{ req }}</span>
                  </li>
                </ul>

                <details class="join-process">
                  <summary>查看加入流程</summary>
                  <ol class="process-flow">
                    <li v-for="(step, index) in processSteps" :key="step" class="process-step">
                      <div class="process-step__circle" aria-hidden="true">{{ index + 1 }}</div>
                      <span class="process-step__text">{{ step }}</span>
                    </li>
                  </ol>
                </details>
              </div>
            </div>
          </aside>

          <!-- Application Form -->
          <div class="join-form-area">
            <div class="application-panel">
              <div class="application-panel__body">
                <h2 v-if="!submitSuccess" class="application-panel__title">填写申请</h2>
                <p class="join-feedback-announcement" role="status">{{ isSubmitting ? '正在提交申请，请稍候。' : '' }}</p>
                <form
                  v-show="!submitSuccess"
                  ref="formEl"
                  @submit.prevent="handleSubmit"
                  @invalid.capture="markAttempt"
                  @input="submitMessage = ''"
                  class="join-form"
                  :aria-busy="isSubmitting"
                >
                  <div v-if="aiPrefilled" class="ai-prefill-banner" role="status">
                    <span class="ai-prefill-banner__icon" aria-hidden="true">◆</span>
                    <span class="ai-prefill-banner__text">已从 AI 招募对话整理出一段游戏经验，请确认或修改后再提交。</span>
                  </div>
                  <div class="form-group form-group--half">
                    <label class="form-label" for="join-name">游戏名 <span class="required">*</span></label>
                    <input
                      id="join-name" autocomplete="nickname"
                      v-model="form.name"
                      :readonly="isSubmitting"
                      class="form-input"
                      :class="{ 'form-input--error': errors.name, 'form-input--valid': isFieldValid('name') }"
                      :aria-invalid="errors.name ? 'true' : 'false'"
                      :aria-describedby="errors.name ? 'join-name-error' : undefined"
                      placeholder="你的游戏内名称"
                      required
                      maxlength="50"
                      @blur="markTouched('name')"
                    />
                    <span v-if="errors.name" id="join-name-error" class="form-error" role="alert">{{ errors.name }}</span>
                  </div>
                  <div class="form-group form-group--half">
                    <label class="form-label" for="join-email">邮箱 <span class="required">*</span></label>
                    <input
                      id="join-email" autocomplete="email" maxlength="100"
                      v-model="form.email"
                      :readonly="isSubmitting"
                      type="email"
                      class="form-input"
                      :class="{ 'form-input--error': errors.email, 'form-input--valid': isFieldValid('email') }"
                      :aria-invalid="errors.email ? 'true' : 'false'"
                      :aria-describedby="errors.email ? 'join-email-error' : undefined"
                      placeholder="your@email.com"
                      required
                      @blur="markTouched('email')"
                    />
                    <span v-if="errors.email" id="join-email-error" class="form-error" role="alert">{{ errors.email }}</span>
                  </div>
                  <details ref="optionalEl" class="optional-fields">
                    <summary>补充游戏经验、Discord 或加入原因（选填）</summary>
                    <div class="form-group">
                      <label class="form-label" for="join-discord">Discord <small>选填</small></label>
                      <input
                        id="join-discord"
                        v-model="form.discord"
                        :readonly="isSubmitting"
                        class="form-input"
                        :class="{ 'form-input--error': errors.discord, 'form-input--valid': isFieldValid('discord') }"
                        :aria-invalid="errors.discord ? 'true' : 'false'"
                        :aria-describedby="errors.discord ? 'join-discord-error' : undefined"
                        placeholder="你的 Discord 用户名"
                        maxlength="50"
                        @blur="markTouched('discord')"
                      />
                      <span v-if="errors.discord" id="join-discord-error" class="form-error" role="alert">{{ errors.discord }}</span>
                    </div>
                    <div class="form-group">
                      <div class="form-field-heading">
                        <label class="form-label" for="join-experience">游戏经验 <small>选填</small></label>
                        <span class="form-field-count" aria-hidden="true" :class="{ 'is-limit': form.experience.length >= 500 }">{{ form.experience.length }} / 500</span>
                      </div>
                      <textarea
                        id="join-experience"
                        v-model="form.experience"
                        :aria-invalid="errors.experience ? 'true' : 'false'"
                        :aria-describedby="errors.experience ? 'join-experience-error' : 'join-writing-limit'"
                        :readonly="isSubmitting"
                        class="form-input form-textarea"
                        placeholder="例如：刚学会降落，想和队友一起跑商。"
                        rows="4"
                        maxlength="500"
                      ></textarea>
                      <span v-if="errors.experience" id="join-experience-error" class="form-error" role="alert">{{ errors.experience }}</span>
                    </div>
                    <div class="form-group">
                      <div class="form-field-heading">
                        <label class="form-label" for="join-reason">加入原因 <small>选填</small></label>
                        <span class="form-field-count" aria-hidden="true" :class="{ 'is-limit': form.reason.length >= 500 }">{{ form.reason.length }} / 500</span>
                      </div>
                      <textarea
                        id="join-reason"
                        v-model="form.reason"
                        :aria-invalid="errors.reason ? 'true' : 'false'"
                        :aria-describedby="errors.reason ? 'join-reason-error' : 'join-writing-limit'"
                        :readonly="isSubmitting"
                        class="form-input form-textarea"
                        placeholder="你为什么想加入我们？"
                        rows="3"
                        maxlength="500"
                      ></textarea>
                      <span v-if="errors.reason" id="join-reason-error" class="form-error" role="alert">{{ errors.reason }}</span>
                    </div>
                  </details>

                  <!-- 错误消息（保持简单） -->
                  <span id="join-writing-limit" hidden>最多 500 个字符。</span>
                  <Transition name="fade">
                    <div
                      v-if="submitMessage"
                      ref="submitError"
                      tabindex="-1"
                      class="form-message form-message--error"
                      role="alert"
                      aria-live="polite"
                    >
                      {{ submitMessage }}
                    </div>
                  </Transition>

                  <button
                    type="submit"
                    class="application-button join-submit"
                    :disabled="isSubmitting"
                    :aria-label="isSubmitting ? '正在提交申请' : '提交申请'"
                  >
                    <span v-if="isSubmitting" class="join-submit__signal" aria-hidden="true"></span>
                    {{ isSubmitting ? '提交中...' : '提交申请' }}
                  </button>
                  <p>提交前请阅读<RouterLink to="/privacy">隐私说明</RouterLink>。</p>
                </form>
                <!-- 提交成功完整面板 -->
                <Transition name="fade">
                  <div
                    v-if="submitSuccess"
                    ref="confirmation"
                    class="success-panel"
                    role="status"
                    aria-labelledby="join-confirmed-title"
                    tabindex="-1"
                  >
                    <div class="success-panel__icon" aria-hidden="true">
                      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="32" cy="32" r="28" opacity="0.3"/>
                        <path class="success-panel__check" d="M20 32l8 8 16-16" stroke-width="3" pathLength="1"/>
                      </svg>
                    </div>
                    <h2 id="join-confirmed-title" class="success-panel__title">申请已提交</h2>
                    <p class="success-panel__desc">申请已进入审核。请先保存这张私密回执，离开或刷新后不再显示。不要公开分享。</p>
                    <div class="receipt-box">
                      <code ref="receiptEl" class="receipt-code" tabindex="0">{{ receipt }}</code>
                      <button type="button" class="application-button" @click="copyReceipt">复制回执</button>
                      <RouterLink class="receipt-lookup" to="/application-status">凭回执查进度</RouterLink>
                      <p v-if="copyMessage" class="copy-message" role="status">{{ copyMessage }}</p>
                    </div>
                    <div class="success-panel__actions">
                      <DiscordInvite class="application-button" />
                      <button type="button" class="application-button application-button--quiet success-panel__btn-secondary" @click="resetForm">重新填写</button>
                    </div>
                  </div>
                </Transition>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import RouteScene from '@/components/common/RouteScene.vue'
import { computed, nextTick, ref, reactive, onMounted } from 'vue'
import { consumeJoinProfile } from '@/services/joinProfile'
import { requirePendingReceipt } from '@/services/applicationReceipt'
import DiscordInvite from '@/components/common/DiscordInvite.vue'
import { dataService } from '@/services/dataService'
import { trackEvent } from '@/services/analyticsService'

const receipt = ref('')
const receiptEl = ref(null)
const optionalEl = ref(null)
const copyMessage = ref('')

async function copyReceipt() {
  const value = receipt.value
  if (!value) return
  try {
    await navigator.clipboard.writeText(value)
    if (receipt.value === value) copyMessage.value = '回执已复制，请保存到安全的位置。'
  } catch {
    if (receipt.value !== value) return
    const code = receiptEl.value
    if (code) {
      code.focus()
      window.getSelection()?.selectAllChildren(code)
    }
    copyMessage.value = '无法自动复制，请手动复制上方完整回执。'
  }
}

// AI 画像标签映射(与 ProfilePanel.vue 一致)
const styleLabels = {
  pvp: 'PVP 战斗',
  trade: '贸易货运',
  exploration: '探索',
  mining: '矿业',
}

const skillLabels = {
  beginner: '新手',
  intermediate: '进阶',
  veteran: '老手',
}

const aiPrefilled = ref(false)

const requirements = [
  '年满 16 周岁，拥有《星际公民》账号。',
  '有麦克风，能用 Discord 语音交流。',
  '每周至少在线 8 小时，遵守战队规章。'
]

const processSteps = ref([
  '提交申请表单',
  '指挥官审核（1-3 天）',
  'Discord 面试沟通',
  '试飞期（2 周）',
  '正式入队',
])

const form = reactive({ name: '', email: '', discord: '', experience: '', reason: '' })
const formEl = ref(null)
const confirmation = ref(null)
const submitError = ref(null)
const attempted = ref(false)
const touched = reactive({ name: false, email: false, discord: false })
const isSubmitting = ref(false)
const submitMessage = ref('')
const submitSuccess = ref(false)

// The recruiter prepares this only after an explicit request. No URL profile import.
onMounted(() => {
  trackEvent('application_form_start')
  const profile = consumeJoinProfile()
  if (!profile) return
  // 构建 experience 摘要
  const lines = ['[AI 招募官画像]']
  if (profile.skillLevel) {
    lines.push(`技能等级:${skillLabels[profile.skillLevel] || profile.skillLevel}`)
  }
  if (profile.playStyle && Array.isArray(profile.playStyle) && profile.playStyle.length) {
    const styles = profile.playStyle.map(s => styleLabels[s] || s).join('、')
    lines.push(`玩法偏好:${styles}`)
  }
  if (profile.timeCommit) {
    lines.push(`时间投入:${profile.timeCommit}`)
  }
  if (profile.shipPref && Array.isArray(profile.shipPref) && profile.shipPref.length) {
    lines.push(`拥有舰船:${profile.shipPref.join('、')}`)
  }

  // 只有有实质内容时才预填(超过标题行)
  if (lines.length > 1) {
    form.experience = lines.join('\n')
    aiPrefilled.value = true
    if (optionalEl.value) optionalEl.value.open = true
    // 转化埋点：AI 画像预填成功
    trackEvent('recruiter_profile_prefill', { fields: lines.length - 1 })
  }
})

// 错误提示与成功态共用校验；首次提交后，输入修正即移除该字段的旧提示。
const fieldErrors = computed(() => ({
  name: !form.name.trim() ? '请输入游戏名' : form.name.length > 50 ? '游戏名不能超过 50 个字符' : '',
  email: !form.email.trim() ? '请输入邮箱'
    : form.email.length > 100 ? '邮箱不能超过 100 个字符'
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) ? '' : '请输入有效的邮箱地址',
  experience: form.experience.length > 500 ? '游戏经验超过 500 个字符，请精简后再提交。' : '',
  reason: form.reason.length > 500 ? '加入原因超过 500 个字符，请精简后再提交。' : '',
  discord: form.discord.length > 50 ? 'Discord 不能超过 50 个字符' : form.discord.trim() && !/^[^#]+(#\d{4})?$/.test(form.discord.trim()) ? 'Discord 格式不正确' : ''
}))
const errors = computed(() => attempted.value
  ? fieldErrors.value
  : { name: '', email: '', discord: '', experience: fieldErrors.value.experience, reason: fieldErrors.value.reason })

function isFieldValid(field) {
  return touched[field] && !fieldErrors.value[field]
}

function markTouched(field) {
  touched[field] = true
}

function markAttempt() {
  attempted.value = true
  submitMessage.value = ''
}

function reveal(target) {
  if (!target?.isConnected) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: target === confirmation.value ? 'start' : 'nearest', behavior: 'instant' })
}

async function handleSubmit() {
  if (isSubmitting.value || submitSuccess.value) return
  markAttempt()
  if (Object.values(fieldErrors.value).some(Boolean)) {
    if (optionalEl.value && (errors.value.discord || errors.value.experience || errors.value.reason)) {
      optionalEl.value.open = true
    }
    await nextTick()
    reveal(formEl.value?.querySelector('[aria-invalid="true"]'))
    return
  }

  const origin = document.activeElement
  isSubmitting.value = true
  try {
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]))
    const result = await dataService.submitApplication(payload)
    receipt.value = requirePendingReceipt(result)
    attempted.value = false
    submitSuccess.value = true
    // 转化埋点：申请提交成功
    trackEvent('application_submit_success', { aiPrefilled: aiPrefilled.value })
    Object.assign(form, { name: '', email: '', discord: '', experience: '', reason: '' })
  } catch (err) {
    submitSuccess.value = false
    submitMessage.value = err.status === 409
      ? '这个邮箱已有申请。请用原回执查进度；找不到回执时请联系招募组。'
      : err.message || '提交失败，填写的内容已保留，请稍后重试。'
    // 转化埋点：申请提交失败
    trackEvent('application_submit_fail', { category: 'submission_error' })
  } finally {
    isSubmitting.value = false
  }
  await nextTick()
  // 禁用提交按钮会让浏览器将焦点交还 body；若用户已移去别处，不抢回。
  if (document.activeElement === origin || document.activeElement === document.body) {
    reveal(submitSuccess.value ? confirmation.value : submitError.value)
  }
}

/**
 * 重置表单状态
 */
async function resetForm() {
  Object.assign(form, { name: '', email: '', discord: '', experience: '', reason: '' })
  Object.keys(touched).forEach(key => { touched[key] = false })
  submitSuccess.value = false
  submitMessage.value = ''
  aiPrefilled.value = false
  receipt.value = ''
  copyMessage.value = ''
  if (optionalEl.value) optionalEl.value.open = false
  attempted.value = false
  await nextTick()
  reveal(formEl.value?.querySelector('#join-name'))
}
</script>

<style scoped src="../styles/application-flow.css"></style>


<style scoped>
.join-page {
  --application-paper: #faf5ec;
  --application-panel: #fffdfa;
  --application-ink: #213746;
  --application-muted: #455965;
  --application-line: #a89e90;
  --application-accent: #205467;
  --application-on-accent: #fff;
  background: radial-gradient(at 92% 9%, #fffbf3, transparent 51%), #f5efe4;
}
.join-content { padding-top: clamp(1.35rem, 4vw, 3rem); scroll-margin-top: 5rem; }
.join-jump {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  gap: .65rem;
  margin-top: 1rem;
  padding: .5rem .8rem;
  font-weight: 700;
  color: #301d0d;
  background: #ffcc8d;
  border: 1px solid transparent;
  text-decoration: none;
}
.join-form .form-input,
.join-form .form-message,
.success-panel {
  scroll-margin-block: calc(var(--header-h) + 2.5rem) 3.5rem;
}
.form-message:focus-visible,
.success-panel:focus-visible {
  outline: 2px solid var(--application-accent);
  outline-offset: 3px;
}
.success-panel { margin-top: 1rem; }
.success-panel__title { font: 700 1.35rem/1.35 var(--exp-sans); color: var(--application-ink); }
.form-field-heading { display: flex; align-items: baseline; justify-content: space-between; gap: .7rem; }
.form-field-heading small { color: var(--application-muted); font-size: .78em; font-weight: 500; }
.form-field-count { color: var(--application-muted); font: 500 .78rem/1.25 var(--font-mono); white-space: nowrap; }
.form-field-count.is-limit { color: var(--application-ink); font-weight: 700; }
.join-feedback-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.join-submit__signal {
  display: inline-block;
  flex: 0 0 .62rem;
  width: .62rem;
  height: .62rem;
  border-radius: 50%;
  background: currentColor;
  margin-inline-end: .55rem;
}
@media (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .join-submit__signal {
    animation: join-signal 650ms ease-out 2;
  }
  body:not(.reduce-motion) .success-panel__check {
    stroke-dasharray: 1;
    animation: join-confirm 290ms cubic-bezier(.2, .7, .3, 1) both;
  }
}
@keyframes join-signal {
  from { opacity: .4; }
  to { opacity: 1; }
}
@keyframes join-confirm {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
.join-submit:active:not(:disabled) { box-shadow: inset 0 0 0 2px var(--application-on-accent); }
.join-entry { display: flex; flex-wrap: wrap; align-items: baseline; gap: .5rem 1rem; }
.join-lookup, .receipt-lookup { display: inline-flex; min-height: 44px; align-items: center; text-underline-offset: .22em; text-decoration: underline; color: var(--scene-muted, var(--application-accent)); }
.join-sidebar, .join-form-area { min-width: 0; }
.join-grid { grid-template-columns: minmax(0, .9fr) minmax(0, 1.65fr); }
.join-process { margin-top: .8rem; padding-top: .25rem; }
.join-process summary, .optional-fields summary {
  cursor: pointer; padding-block: .65rem; min-height: 44px; font-weight: 650; line-height: 1.45; color: var(--application-accent);
}
.optional-fields { border-block: 1px solid var(--application-line); }
.optional-fields .form-group { margin-block: .6rem 1.1rem; }
.receipt-box { display: flex; gap: .65rem 1rem; flex-wrap: wrap; margin: 1rem 0; align-items: center; }
.receipt-code { user-select: all; width: 100%; padding: .85rem; line-height: 1.65; font: 500 1rem/1.65 var(--font-mono); overflow-wrap: anywhere; background: var(--application-paper); }
.copy-message { flex-basis: 100%; margin: 0; }
.receipt-code:focus-visible, .optional-fields summary:focus-visible, .join-process summary:focus-visible { outline: 2px solid var(--application-accent); }
@media (max-width: 820px) {
  .join-grid { grid-template-columns: minmax(0, 1fr); gap: .85rem; }
  .join-content { padding-top: .85rem; }
  .join-page { --application-inset: 1rem; }
  .requirements-list { margin-top: .65rem; gap: .3rem; }
  .requirements-item { font-size: .9rem; gap: .4rem; }
  .join-sidebar .application-panel__body { padding-block-end: .35rem; }
  .join-form { margin-top: .75rem; gap: .8rem; }
  .join-process { margin-top: .6rem; padding-top: 0; }
  .join-entry { align-items: center; margin-top: .65rem; }
  .join-jump { margin-top: 0; }
  .join-page :deep(.route-scene__mark) { display: none; }
  .join-page :deep(.route-scene__copy) { padding-bottom: 1rem; }
}
.join-jump:hover { background: #ffdda9; }
.join-jump:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
</style>
