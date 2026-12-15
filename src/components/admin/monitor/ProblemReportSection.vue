<template>
  <section class="panel">
    <header class="panel-head">
      <h2 class="panel-title">前端回报</h2>
      <div class="filters">
        <input
          v-model="reportRequestId"
          class="input"
          type="search"
          aria-label="按 requestId 检索"
          placeholder="按 requestId 检索"
        />
        <button class="btn btn-outline btn-sm" type="button" @click="loadReports">查询</button>
      </div>
    </header>

    <p v-if="!reports.length" class="empty">暂无回报记录</p>

    <ul v-else class="report-list">
      <li v-for="report in reports" :key="report.id" class="report-item">
        <div class="report-head">
          <span class="badge badge-status">{{ report.category }}</span>
          <span v-if="report.requestId" class="report-rid">{{ report.requestId.slice(0, 8) }}</span>
          <span class="report-time">{{ timeAgo(report.createdAt) }}</span>
        </div>
        <p class="report-msg">{{ report.message || '（无描述）' }}</p>
        <details v-if="report.browser || report.payload">
          <summary>浏览器与附加数据</summary>
          <pre>{{ JSON.stringify({ browser: report.browser, payload: report.payload }, null, 2) }}</pre>
        </details>
      </li>
    </ul>

    <div class="report-more">
      <button
        v-if="reports.length >= REPORT_PAGE_SIZE"
        class="btn btn-outline btn-sm"
        type="button"
        :disabled="reportLoading"
        @click="loadMoreReports"
      >
        {{ reportLoading ? '加载中…' : '加载更多' }}
      </button>
    </div>
  </section>
</template>

<script setup>
defineProps(['REPORT_PAGE_SIZE', 'reports', 'reportLoading', 'timeAgo', 'loadReports', 'loadMoreReports'])
const reportRequestId = defineModel('reportRequestId')
</script>
