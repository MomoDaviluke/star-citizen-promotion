<template>
  <svg
    width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
  >
    <path :d="paths[name]" />
  </svg>
</template>

<script setup>
defineProps({ name: { type: String, required: true } })

// 后台导航、统计和快捷入口共用图标，不依赖操作系统的 emoji 字形。
const paths = {
  console: 'M3 4h18v16H3z M7 9l3 3-3 3m6 0h4',
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  members: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20v-1a6 5 0 0 1 12 0v1 M16 4a4 4 0 0 1 0 8M17 14a6 5 0 0 1 5 5v1',
  projects: 'M3 5h7l2 3h9v12H3z M3 11h18',
  applications: 'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6',
  pilots: 'M12 2l9 18-9-4-9 4z M12 16v-5',
  settings: 'M3 7h4m6 0h8 M3 17h9m6 0h3 M13 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  monitor: 'M2 12h5l3-8 4 16 3-8h5',
  close: 'M5 5l14 14M19 5 5 19',
  back: 'M20 12H4m7-7-7 7 7 7'
}
</script>
