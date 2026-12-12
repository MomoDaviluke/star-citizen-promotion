<template>
  <AccountScene
    class="query-page"
    title="申请状态"
    code="APPLICATION"
    image="/images/sc/briefing-1280.webp"
    mobile-image="/images/sc/briefing-640.webp"
    warm
  >
    <h2 id="query-heading">查询申请</h2>
    <form
      class="query-form"
      aria-labelledby="query-heading"
      :aria-busy="isQuerying"
      @submit.prevent="queryApplication"
    >
      <div class="form-group">
        <label for="lookup-receipt">申请回执</label>
        <input
          id="lookup-receipt"
          v-model.trim="queryReceipt"
          autocomplete="off"
          spellcheck="false"
          autocapitalize="none"
          type="password"
          :readonly="isQuerying"
          placeholder="粘贴 64 位私密回执"
          @input="clearResult"
          :aria-invalid="invalidReceipt ? 'true' : 'false'"
          aria-describedby="lookup-help"
          required
        />
        <span id="lookup-help" class="form-hint">请勿分享回执。这里只显示审核状态和提交时间。</span>
      </div>
      <button type="submit" class="account-action" :disabled="isQuerying">
        {{ isQuerying ? '查询中...' : '查询状态' }}
      </button>
    </form>

    <p v-if="invalidReceipt" class="form-message application-error" role="alert">请输入完整的 64 位回执，只包含数字和小写字母 a 到 f。</p>
    <p v-if="queryFailed" role="alert" class="form-message application-error">暂时无法查询，请稍后重试。</p>
    <div aria-live="polite" aria-atomic="true">
      <section v-if="application" class="result-card" aria-labelledby="result-heading">
        <h3 id="result-heading">申请详情</h3>
        <div class="result-content">
          <div class="status-banner" :class="`status-${application.status}`">
            <span class="status-icon" aria-hidden="true" v-html="statusIcon"></span>
            <span class="status-text">{{ statusText }}</span>
          </div>
          <dl class="detail-item">
            <dt>提交时间</dt>
            <dd><time :datetime="application.created_at">{{ formatDate(application.created_at) }}</time></dd>
          </dl>
          <div v-if="application.status === 'approved'" class="next-steps">
            <h4>下一步</h4>
            <p>申请已通过审核，欢迎加入舰队！</p>
            <DiscordInvite />
          </div>
          <div v-else-if="application.status === 'rejected'" class="next-steps">
            <h4>说明</h4>
            <p>这次申请未通过审核。您可以在一段时间后重新提交。</p>
            <RouterLink to="/join">重新申请</RouterLink>
          </div>
        </div>
      </section>

      <section v-else-if="notFound" class="not-found-card" role="status">
        <h3>未找到申请记录</h3>
        <p>请核对回执是否完整，不要重复提交申请。</p>
      </section>
    </div>
    <p class="receipt-help">早期申请没有回执，或找不到回执？<RouterLink to="/contact">联系招募组</RouterLink>，请勿在公开频道发布邮箱或回执。</p>
  </AccountScene>
</template>

<script setup>
/**
 * 申请状态查询视图组件逻辑
 * @description 提供用户通过私密回执查询入队申请状态的功能
 * @summary 支持查询申请详情、展示审核状态和相关操作指引
 */

import { ref, computed } from 'vue'
import DiscordInvite from '@/components/common/DiscordInvite.vue'
import AccountScene from '@/components/common/AccountScene.vue'
import { dataService } from '@/services'
import { isReceipt } from '@/services/applicationReceipt'

/** 查询回执输入值 */
const queryReceipt = ref('')
/** 查询到的申请数据 */
const application = ref(null)
/** 是否未找到申请记录 */
const notFound = ref(false)
const queryFailed = ref(false)
/** 是否正在查询中 */
const isQuerying = ref(false)
const invalidReceipt = ref(false)

function clearResult() {
  invalidReceipt.value = false
  queryFailed.value = false
  notFound.value = false
  application.value = null
}

/**
 * 状态图标计算属性
 * @description 根据申请状态返回对应的 SVG 图标
 * @returns {string} SVG 图标 HTML
 */
const statusIcon = computed(() => {
  const icons = {
    pending: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    approved: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
    rejected: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>'
  }
  return icons[application.value?.status] || ''
})

/**
 * 状态文本计算属性
 * @description 根据申请状态返回对应的中文描述
 * @returns {string} 状态文本
 */
const statusText = computed(() => {
  const texts = {
    pending: '审核中',
    approved: '已通过',
    rejected: '未通过'
  }
  return texts[application.value?.status] || '未知'
})

/**
 * 查询申请状态
 * @description 根据输入的回执查询对应的入队申请信息
 * @async
 */
async function queryApplication() {
  if (isQuerying.value) return
  clearResult()
  if (!isReceipt(queryReceipt.value)) {
    invalidReceipt.value = true
    return
  }
  isQuerying.value = true

  try {
    const response = await dataService.getApplicationStatus(queryReceipt.value)
    if (response?.success !== true || response.data === undefined) {
      queryFailed.value = true
    } else if (response.data === null) {
      notFound.value = true
    } else {
      const { status, created_at } = response.data
      if (['pending', 'approved', 'rejected'].includes(status) &&
          typeof created_at === 'string' && Number.isFinite(Date.parse(created_at))) {
        application.value = { status, created_at }
      } else {
        queryFailed.value = true
      }
    }
  } catch {
    queryFailed.value = true
  } finally {
    isQuerying.value = false
  }
}

/**
 * 格式化日期字符串
 * @description 将 ISO 日期字符串格式化为中文本地化格式
 * @param {string} dateStr - ISO 格式日期字符串
 * @returns {string} 格式化后的中文日期
 */
function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<style scoped>
.receipt-help { margin: 1rem 0 0; line-height: 1.6; font-size: .9rem; }
.receipt-help a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: underline; }
.query-page { --account-position: 39% center; }
.application-error, .result-card, .not-found-card { margin-top: 1.5rem; }
.result-card, .not-found-card {
  padding-top: 1.25rem;
  border-top: 1px solid var(--rule);
}
h3, h4 {
  margin: 0 0 .6rem;
  color: var(--ink);
  font: 650 1.12rem/1.4 var(--exp-sans);
}
h4 { margin-bottom: .25rem; font-size: 1rem; }
.status-banner {
  display: flex;
  align-items: center;
  gap: .6rem;
  margin: .8rem 0;
  padding: .65rem .85rem;
  border-inline-start: 3px solid currentColor;
  background: #fffaf2;
  font-weight: 680;
}
.status-approved { color: #125843; }
.status-rejected { color: var(--error); }
.status-pending { color: #7a490b; }
.status-icon { display: inline-grid; }
.status-icon :deep(svg) { width: 1.35rem; height: 1.35rem; }
.detail-item { display: flex; flex-wrap: wrap; gap: .25rem 1rem; }
dt, p { color: var(--muted); }
.detail-item, .next-steps p, .not-found-card p { font-size: .92rem; }
.next-steps { margin-top: .95rem; }
.result-content a, .not-found-card a { display: inline-flex; align-items: center; min-height: 44px; }
@media (min-width: 881px) {
  /* 查询结果在原表单下方展开，不让键盘用户的提交按钮随结果上下移动。 */
  .query-page { align-items: start; }
  .query-page :deep(.account-scene__body) { padding-top: clamp(3rem, 13vh, 7rem); }
}
</style>
