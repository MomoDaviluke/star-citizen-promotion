<template>
  <section class="panel">
    <header class="panel-head">
      <h2 class="panel-title">告警</h2>
      <div class="filters">
        <select v-model="alertStatus" class="select" aria-label="告警状态">
          <option value="">全部状态</option>
          <option value="active">未处理</option>
          <option value="acked">已认领</option>
          <option value="resolved">已恢复</option>
        </select>
        <select v-model="alertSeverity" class="select" aria-label="告警级别">
          <option value="">全部级别</option>
          <option value="critical">critical</option>
          <option value="warn">warn</option>
        </select>
      </div>
    </header>

    <p v-if="!alerts.length" class="empty">当前没有符合条件的告警</p>

    <ul v-else class="alert-list">
      <li v-for="alert in alerts" :key="alert.id" class="alert-item">
        <div class="alert-main">
          <span class="badge" :class="alert.severity === 'critical' ? 'badge-critical' : 'badge-warn'">
            {{ alert.severity }}
          </span>
          <span class="alert-rule">{{ alert.rule }}</span>
          <span class="alert-metric">
            实测 {{ alert.metricValue }} / 阈值 {{ alert.threshold }}
          </span>
          <span class="badge badge-status">{{ statusLabel(alert.status) }}</span>
          <span v-if="alert.hitCount > 1" class="alert-hits">命中 {{ alert.hitCount }} 次</span>
          <span class="alert-time">{{ timeAgo(alert.createdAt) }}</span>
          <div class="alert-actions">
            <button
              v-if="alert.status === 'active'"
              class="btn btn-outline btn-sm"
              type="button"
              @click="handleAck(alert.id)"
            >
              认领
            </button>
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              @click="toggleSnapshot(alert.id)"
            >
              {{ expandedId === alert.id ? '收起快照' : '查看快照' }}
            </button>
          </div>
        </div>

        <div v-if="expandedId === alert.id" class="snapshot">
          <p class="snapshot-msg">{{ alert.message }}</p>
          <div class="snapshot-grid">
            <div>
              <h4>触发时刻采样</h4>
              <pre>{{ formatSample(alert.snapshot?.sample) }}</pre>
            </div>
            <div>
              <h4>同期错误请求</h4>
              <p v-if="!alert.snapshot?.recentErrors?.length" class="empty-inline">无 5xx 记录</p>
              <ul v-else class="error-list">
                <li v-for="err in alert.snapshot.recentErrors" :key="err.requestId">
                  <button class="link" type="button" @click="searchByRequest(err.requestId)">
                    {{ err.requestId.slice(0, 8) }}
                  </button>
                  <span>{{ err.method }} {{ err.route }}</span>
                  <span class="badge badge-critical">{{ err.statusCode }}</span>
                  <span>{{ err.durationMs }}ms</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
defineProps([
  'alerts', 'expandedId', 'timeAgo', 'statusLabel', 'formatSample', 'handleAck', 'toggleSnapshot',
  'searchByRequest'
])
const alertStatus = defineModel('alertStatus')
const alertSeverity = defineModel('alertSeverity')
</script>
