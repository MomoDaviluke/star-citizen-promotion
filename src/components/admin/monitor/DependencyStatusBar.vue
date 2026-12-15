<template>
  <section class="panel">
    <h2 class="panel-title">依赖健康</h2>
    <div class="deps">
      <div class="dep-item">
        <span class="dep-name">MySQL 连接池</span>
        <span class="dep-value">
          {{ latest?.dbPool?.activeConnections ?? "—" }} / {{ latest?.dbPool?.connectionLimit ?? "—" }} 活跃
          <span v-if="latest?.dbPool?.waitingRequests > 0" class="badge badge-warn">
            等待 {{ latest.dbPool.waitingRequests }}
          </span>
        </span>
      </div>
      <div class="dep-item">
        <span class="dep-name">Redis</span>
        <span class="dep-value">
          <span :class="latest?.redis?.up ? 'dot dot-ok' : 'dot dot-down'"></span>
          {{ latest?.redis?.up ? `在线 ${latest?.redis?.latencyMs ?? 0}ms` : '离线' }}
        </span>
      </div>
      <div class="dep-item">
        <span class="dep-name">接口（近 60 秒）</span>
        <span class="dep-value">
          {{ requestStats.count }} 次 · P95 {{ requestStats.p95LatencyMs }}ms ·
          5xx {{ (requestStats.errorRate5xx * 100).toFixed(1) }}%
        </span>
      </div>
    </div>
  </section>
</template>

<script setup>
defineProps(['latest', 'requestStats'])
</script>
