<!--
  @file 管理后台仪表盘
  @description 展示站点统计数据和快捷操作入口
  @module views/admin/Dashboard
-->

<template>
  <div class="dashboard">
    <section class="stats-grid">
      <article
        v-for="(stat, index) in stats"
        :key="stat.label"
        class="stat-card"
        :style="{ animationDelay: `${index * 0.1}s` }"
      >
        <div class="stat-icon"><AdminIcon :name="stat.icon" /></div>
        <div class="stat-content">
          <h3 class="stat-value">{{ stat.value }}</h3>
          <p class="stat-label">{{ stat.label }}</p>
        </div>
      </article>
    </section>

    <section class="dashboard-grid">
      <div class="card recent-applications">
        <div class="card-header">
          <h3>最近申请</h3>
          <RouterLink to="/admin/applications" class="view-all">
            查看全部 →
          </RouterLink>
        </div>
        <div class="application-list">
          <div
            v-for="app in recentApplications"
            :key="app.id"
            class="application-item"
          >
            <div class="app-info">
              <span class="app-name">{{ app.name }}</span>
              <span class="app-email">{{ app.email }}</span>
            </div>
            <div class="app-meta">
              <span class="app-date">{{ formatDate(app.created_at) }}</span>
              <span class="app-status" :class="`status-${app.status}`">
                {{ getApplicationStatusLabel(app.status) }}
              </span>
            </div>
          </div>
          <div v-if="applicationsFailed" role="alert">申请加载失败，请刷新重试。</div>
          <div v-else-if="recentApplications.length === 0" class="empty-state">
            暂无申请记录
          </div>
        </div>
      </div>

      <div class="card quick-actions">
        <div class="card-header">
          <h3>快捷操作</h3>
        </div>
        <div class="action-grid">
          <RouterLink to="/admin/members" class="action-item">
            <AdminIcon class="action-icon" name="members" />
            <span class="action-label">成员管理</span>
          </RouterLink>
          <RouterLink to="/admin/projects" class="action-item">
            <AdminIcon class="action-icon" name="projects" />
            <span class="action-label">项目管理</span>
          </RouterLink>
          <RouterLink to="/admin/pilots" class="action-item">
            <AdminIcon class="action-icon" name="pilots" />
            <span class="action-label">飞行员管理</span>
          </RouterLink>
          <RouterLink to="/admin/settings" class="action-item">
            <AdminIcon class="action-icon" name="settings" />
            <span class="action-label">站点设置</span>
          </RouterLink>
        </div>
      </div>

      <div class="card activity-log">
        <div class="card-header">
          <h3>活动日志</h3>
        </div>
        <div class="log-list">
          <div
            v-for="(log, index) in activityLogs"
            :key="index"
            class="log-item"
          >
            <span class="log-action">{{ log.action }}</span>
            <span class="log-entity">{{ log.entity }}</span>
            <span class="log-time">{{ log.time }}</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { createLogger } from '../../utils/logger.js'
const logger = createLogger('Dashboard')

/**
 * 管理后台仪表盘组件逻辑
 * @description 展示管理后台的核心数据概览，包括统计卡片、待审核申请和活动日志
 * @summary 通过聚合多个 API 请求提供管理员一站式的数据监控面板
 */

import { ref, onMounted } from 'vue'
import AdminIcon from '@/components/admin/AdminIcon.vue'
import { dataService } from '@/services'
import { getApplicationStatusLabel } from '@/utils/labelMaps'

/**
 * 统计卡片数据
 * @description 展示活跃成员、进行中项目、待审核申请、王牌飞行员四个核心指标
 * @property {string} icon - 后台图标名称
 * @property {string} label - 指标名称
 * @property {string|number} value - 指标数值
 */
const stats = ref([
  { icon: 'members', label: '活跃成员', value: '—' },
  { icon: 'projects', label: '进行中项目', value: '—' },
  { icon: 'applications', label: '待审核申请', value: '—' },
  { icon: 'pilots', label: '王牌飞行员', value: '—' }
])

/** 最近提交的申请列表 */
const recentApplications = ref([])
const applicationsFailed = ref(false)
/** 活动日志列表 */
const activityLogs = ref([])

/**
 * 加载仪表盘数据
 * @description 并行请求统计数据和待审核申请，更新仪表盘展示
 * @async
 * @summary 单个请求失败时保留其余卡片
 */
async function loadDashboardData() {
  try {
    // 并行获取统计数据、待审核申请和活动日志
    const [summaryResult, applicationsResult, logsResult] = await Promise.allSettled([
      dataService.getStats(),
      dataService.getApplications({ limit: 5, status: 'pending' }),
      dataService.getActivityLogs({ limit: 10 })
    ])

    const summary = summaryResult.status === 'fulfilled' ? summaryResult.value?.summary : null
    const appsRes = applicationsResult.status === 'fulfilled' ? applicationsResult.value : null
    const logsRes = logsResult.status === 'fulfilled' ? logsResult.value : null
    stats.value[0].value = summary?.activeMembers ?? '—'
    stats.value[1].value = summary?.activeProjects ?? '—'
    stats.value[2].value = appsRes?.pagination?.total ?? '—'
    stats.value[3].value = summary?.activePilots ?? '—'
    applicationsFailed.value = !appsRes?.success
    recentApplications.value = appsRes?.data ?? []

    // 更新活动日志
    if (logsRes?.success && logsRes.data) {
      activityLogs.value = logsRes.data.map(log => ({
        action: log.action,
        entity: log.entity_type || '',
        time: formatDate(log.created_at)
      }))
    }
  } catch (error) {
    logger.error('加载仪表盘数据失败:', error)
  }
}

/**
 * 格式化日期
 * @description 将 ISO 日期字符串格式化为短日期格式（如：1月15日）
 * @param {string} dateStr - ISO 格式日期字符串
 * @returns {string} 格式化后的短日期
 */
function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

/** 组件挂载时加载仪表盘数据 */
onMounted(() => {
  loadDashboardData()
})
</script>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
  background: var(--exp-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  animation: fadeInUp 0.5s ease both;
}

.stat-icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(95, 169, 255, 0.1);
  border-radius: 8px;
  color: var(--exp-accent);
}

.stat-content {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.stat-value {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  margin: 0;
  font-size: 0.8rem;
  color: var(--color-text-dim);
}

.dashboard-grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(290px, 1fr);
  gap: 1.5rem;
}

.card {
  background: var(--exp-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 1.25rem;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--color-border);
}

.card-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.view-all {
  font-size: 0.8rem;
  color: var(--color-highlight);
}

.application-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.application-item {
  flex-wrap: wrap;
  gap: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem;
  background: rgba(95, 169, 255, 0.05);
  border-radius: 4px;
}

.app-info {
  min-width: 0;
  overflow-wrap: anywhere;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.app-name {
  font-weight: 500;
}

.app-email {
  font-size: 0.8rem;
  color: var(--color-text-dim);
}

.app-meta {
  flex-shrink: 0;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.app-date {
  font-size: 0.75rem;
  color: var(--color-text-dim);
}

.app-status {
  padding: 0.2rem 0.5rem;
  border-radius: 3px;
  font-size: 0.7rem;
  font-weight: 600;
}

.status-pending {
  background: rgba(255, 159, 67, 0.15);
  color: var(--color-status-warning);
}

.status-approved {
  background: rgba(78, 205, 196, 0.15);
  color: var(--color-status-online);
}

.status-rejected {
  background: rgba(255, 107, 107, 0.15);
  color: var(--color-status-danger);
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--color-text-dim);
}

.action-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

.action-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  background: rgba(95, 169, 255, 0.05);
  border: 1px solid var(--color-border);
  border-radius: 6px;
  transition: all var(--duration-fast);
}

.action-item:hover {
  background: rgba(95, 169, 255, 0.1);
  border-color: var(--color-accent);
}

.action-icon {
  color: var(--exp-accent);
}

.action-label {
  font-size: 0.8rem;
  color: var(--color-text-dim);
}

.log-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.log-item {
  overflow-wrap: anywhere;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--color-border);
  font-size: 0.85rem;
}

.log-item:last-child {
  border-bottom: none;
}

.log-action {
  color: var(--color-highlight);
}

.log-entity {
  flex: 1;
  color: var(--color-text-dim);
}

.log-time {
  flex-shrink: 0;
  font-size: 0.75rem;
  color: var(--color-text-dim);
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 1150px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 540px) {
  .dashboard,
  .dashboard-grid {
    gap: 1rem;
  }

  .stats-grid {
    gap: 0.75rem;
  }

  .stat-card {
    padding: 0.75rem;
    gap: 0.5rem;
  }

  .stat-icon {
    width: 28px;
    height: 32px;
  }

  .stat-label {
    font-size: 0.75rem;
  }

  .card {
    padding: 1rem;
  }

  .app-meta {
    width: 100%;
    justify-content: space-between;
  }
}
</style>
