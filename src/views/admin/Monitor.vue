<!--
  @file 系统监控面板
  @description 展示后端资源指标趋势、依赖健康、告警列表与前端问题回报，
               支持按 requestId 串联前后端证据定位问题
  @module views/admin/Monitor
-->

<template>
  <div class="monitor">
    <section class="panel toolbar">
      <div class="toolbar-left">
        <label class="switch">
          <input v-model="autoRefresh" type="checkbox" />
          <span>自动刷新（5 秒）</span>
        </label>
        <span class="updated">最后更新：{{ updatedLabel }}</span>
        <span
          v-if="schedulerHealth"
          class="self-health"
          :title="schedulerHealth.selfAlert.active ? schedulerHealth.selfAlert.message : '调度器运行正常'"
        >
          <span class="dot" :class="schedulerHealth.selfAlert.active ? 'dot-down' : 'dot-ok'"></span>
          监控自检{{ schedulerHealth.selfAlert.active ? '异常' : '正常' }}
          <template v-if="schedulerHealth.consecutiveFailures > 0">
            · 连续失败 {{ schedulerHealth.consecutiveFailures }}
          </template>
        </span>
      </div>
      <div class="toolbar-right">
        <button class="btn btn-outline" type="button" :disabled="loading" @click="refreshAll">
          {{ loading ? '刷新中…' : '立即刷新' }}
        </button>
        <button class="btn btn-primary" type="button" @click="openReportDialog">
          回报问题
        </button>
      </div>
    </section>

    <p v-if="error" class="error-banner">{{ error }}</p>

    <!-- 资源概览 -->
    <MetricCardsGrid
      :resourceCards="resourceCards"
    />

    <!-- 依赖健康 -->
    <DependencyStatusBar
      :latest="latest"
      :requestStats="requestStats"
    />

    <!-- 告警列表 -->
    <AlertManagerPanel
      :alerts="alerts"
      :expandedId="expandedId"
      :timeAgo="timeAgo"
      :statusLabel="statusLabel"
      :formatSample="formatSample"
      :handleAck="handleAck"
      :toggleSnapshot="toggleSnapshot"
      :searchByRequest="searchByRequest"
      v-model:alertStatus="alertStatus"
      v-model:alertSeverity="alertSeverity"
    />

    <!-- 前端回报 -->
    <ProblemReportSection ref="reportSection"
      :REPORT_PAGE_SIZE="REPORT_PAGE_SIZE"
      :reports="reports"
      :reportLoading="reportLoading"
      :timeAgo="timeAgo"
      :loadReports="loadReports"
      :loadMoreReports="loadMoreReports"
      v-model:reportRequestId="reportRequestId"
    />

    <!-- 回报弹窗 -->
    <div v-if="reportOpen" class="modal-mask" @click.self="reportOpen = false">
      <div
        class="modal"
        v-dialog-focus
        role="dialog" aria-modal="true"
        @keydown.esc.stop="reportOpen = false"
        aria-labelledby="report-title"
      >
        <h3 id="report-title">回报问题</h3>
        <label class="field">
          <span>类别</span>
          <select v-model="reportForm.category" class="select">
            <option value="frontend_error">前端报错</option>
            <option value="slow_page">页面卡顿</option>
            <option value="api_failure">接口失败</option>
            <option value="manual">其他</option>
          </select>
        </label>
        <label class="field">
          <span>描述</span>
          <textarea v-model="reportForm.message" rows="4" class="input"
            placeholder="描述你遇到的问题，例如：打开成员页白屏"></textarea>
        </label>
        <label class="field">
          <span>关联 requestId（可选）</span>
          <input v-model="reportForm.requestId" class="input" placeholder="从响应头 X-Request-ID 获取" />
        </label>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" @click="reportOpen = false">取消</button>
          <button class="btn btn-primary" type="button" :disabled="!reportForm.message" @click="submitReport">
            提交回报
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { vDialogFocus } from '@/views/admin/dialogFocus'
import MetricCardsGrid from '@/components/admin/monitor/MetricCardsGrid.vue'
import DependencyStatusBar from '@/components/admin/monitor/DependencyStatusBar.vue'
import AlertManagerPanel from '@/components/admin/monitor/AlertManagerPanel.vue'
import ProblemReportSection from '@/components/admin/monitor/ProblemReportSection.vue'
import { useMonitorPage } from '@/composables/useMonitorPage'

const {
  REPORT_PAGE_SIZE, alerts, reports, autoRefresh, loading, error, expandedId, alertStatus,
  alertSeverity, reportRequestId, reportLoading, reportSection, reportOpen, reportForm, latest,
  schedulerHealth, requestStats, updatedLabel, resourceCards, timeAgo, statusLabel, formatSample,
  loadReports, loadMoreReports, refreshAll, handleAck, toggleSnapshot, searchByRequest,
  openReportDialog, submitReport
} = useMonitorPage()
</script>

<style scoped src="./Monitor.css"></style>
