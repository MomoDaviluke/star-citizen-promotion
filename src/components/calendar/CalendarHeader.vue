<template>
  <div class="calendar-controls">
    <h2 id="month-title" class="current-date" aria-live="polite">{{ formattedDate }}</h2>
    <div class="nav-group sheet-tools" role="group" aria-label="切换月份">
      <button type="button" @click="goPrev">
        <span aria-hidden="true">←</span>
        上一月
      </button>
      <button type="button" @click="goToday">今天</button>
      <button type="button" @click="goNext">
        下一月
        <span aria-hidden="true">→</span>
      </button>
    </div>
    <div class="view-group sheet-tools" role="group" aria-label="日历视图">
      <button
        v-for="mode in viewModes"
        :key="mode.value"
        type="button"
        :aria-pressed="viewMode === mode.value"
        @click="setViewMode(mode.value)"
      >
        {{ mode.label }}
      </button>
      <button
        v-if="isAdmin"
        type="button"
        @click="openCreateDialog"
      >
        + 创建任务
      </button>
    </div>
  </div>
</template>

<script setup>
defineProps([
  'viewMode', 'viewModes', 'isAdmin', 'formattedDate', 'setViewMode', 'goToday', 'goNext', 'goPrev',
  'openCreateDialog'
])
</script>

<style scoped>
.calendar-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem 1.5rem;
  margin-bottom: 1.5rem;
}
.calendar-controls h2 {
  font-size: clamp(1.5rem, 2.35vw, 2.3rem);
  font-variant-numeric: tabular-nums;
}
.view-group {
  margin-left: auto;
}
.calendar-controls .sheet-tools {
  gap: 0;
}
.calendar-controls .sheet-tools button {
  gap: 0.55rem;
}
.calendar-controls .sheet-tools button + button {
  margin-left: -1px;
}
.calendar-controls .sheet-tools button:focus-visible {
  z-index: 1;
}
@media (max-width: 800px) {
  .calendar-controls {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.85rem 0.5rem;
    margin-bottom: 1rem;
  }
  .calendar-controls h2 {
    font-size: 1.45rem;
  }
  .view-group {
    grid-row: 1;
    grid-column: 2;
    justify-content: flex-end;
  }
  .nav-group {
    grid-column: 1/-1;
    grid-row: 2;
  }
  .nav-group button {
    flex: 1;
  }
}
@media (max-width: 410px) {
  .view-group {
    max-width: 8rem;
  }
  .view-group button:last-child:nth-child(3) {
    margin-top: 0.4rem;
  }
}
</style>
