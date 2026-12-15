<template>
  <section class="grid-cards">
    <article v-for="card in resourceCards" :key="card.key" class="panel metric-card">
      <header class="metric-head">
        <span class="metric-label">{{ card.label }}</span>
        <span class="metric-value" :class="card.level">{{ card.display }}</span>
      </header>
      <svg class="sparkline" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true">
        <path :d="card.path" fill="none" stroke="currentColor" stroke-width="1.5" />
      </svg>
      <footer class="metric-foot">
        阈值 warn {{ card.warn }} / critical {{ card.critical }}
      </footer>
    </article>
  </section>
</template>

<script setup lang="ts">
import type { useMonitorPage } from '@/composables/useMonitorPage'

defineProps<{ resourceCards: ReturnType<typeof useMonitorPage>['resourceCards']['value'] }>()
</script>
