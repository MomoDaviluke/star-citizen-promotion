<template>
  <dl class="hero-data-panel">
    <div v-for="item in items" :key="item.label" class="hero-data-panel__item">
      <dt>{{ item.label }}</dt><dd>{{ item.value }}</dd>
    </div>
  </dl>
</template>

<script setup>
defineProps({ items: { type: Array, required: true } })
</script>

<style scoped>
.hero-data-panel { flex: 1; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr)); gap: 1rem; margin: 0; }
.hero-data-panel__item { display: grid; align-content: start; gap: .3rem; border-inline-start: 1px solid var(--color-border-hover); padding-inline-start: clamp(.65rem, 2vw, 1.6rem); }
dt { font: 600 .68rem/1.4 var(--font-data); letter-spacing: .06em; color: var(--color-text-label); }
dd { margin: 0; color: var(--color-text-heading); font: 650 clamp(.9rem, 1.8vw, 1.3rem)/1.2 var(--font-data); }
@media (max-width: 550px) { .hero-data-panel { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
