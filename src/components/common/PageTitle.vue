<template>
  <header class="page-title">
    <h1>{{ title }}</h1>
    <p class="subtitle">{{ subtitle }}</p>
  </header>
</template>

<script setup>
defineProps({ title: { type: String, required: true }, subtitle: { type: String, default: '' } })
</script>

<style scoped>
.page-title {
  border-top: 2px solid var(--exp-accent);
  padding-block: clamp(1.7rem, 3.8vw, 3.4rem) clamp(1.3rem, 3.3vw, 2.5rem);
  text-align: left;
  font-family: var(--exp-sans);
}
h1 {
  margin: 0;
  font: 700 clamp(2rem, 5vw, 4.35rem)/1.15 var(--exp-sans);
  letter-spacing: -0.045em;
  color: var(--exp-ink);
}
.subtitle {
  color: var(--exp-muted);
  font-size: clamp(0.96rem, 1.5vw, 1.12rem);
  margin: 0.7rem 0 0;
  line-height: 1.6;
}
.subtitle:empty {
  display: none;
}

.page-title {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-top: 0;
  padding-top: clamp(2.1rem, 4.2vw, 4.2rem);
}
.page-title::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, var(--exp-accent), var(--exp-line) 30%, transparent);
}
.page-title::after {
  content: '';
  position: absolute;
  z-index: -1;
  pointer-events: none;
  inset: 0;
  background: radial-gradient(
    ellipse 58% 120% at 66% -58%,
    color-mix(in srgb, var(--exp-accent) 15%, transparent),
    transparent 85%
  );
}
</style>
