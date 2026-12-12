<template>
  <header class="page-header">
    <span v-if="tag" class="page-header__tag">{{ tag }}</span>
    <h1 class="page-header__title">{{ title }}</h1>
    <p v-if="subtitle" class="page-header__subtitle">{{ subtitle }}</p>
    </header>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: String,
  tag: String,
})
</script>

<style scoped>
.page-header { margin-block-end: clamp(1.7rem,3.8vw,3.5rem); padding-block: clamp(1.7rem,3.8vw,3rem); border-bottom: 1px solid var(--exp-line); border-top: 2px solid var(--exp-accent); font-family: var(--exp-sans); }
.page-header__tag { display: block; margin: 0 0 .65rem; color: var(--exp-muted); font-size: .8rem; }
.page-header__title { margin: 0; color: var(--exp-ink); font: 700 clamp(2rem,5vw,4.35rem)/1.12 var(--exp-sans); letter-spacing: -.045em; }
.page-header__subtitle { max-width: 52ch; margin: .75rem 0 0; color: var(--exp-muted); font-size: clamp(.96rem,1.5vw,1.12rem); line-height: 1.65; }
</style>
