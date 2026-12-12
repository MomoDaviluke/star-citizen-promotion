<template>
  <Teleport to="body">
    <div class="route-progress" :class="{ 'is-active': active }" aria-hidden="true">
      <div class="route-progress__bar"></div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref } from 'vue'

const active = ref(false)
function start() {
  active.value = true
}
function finish() {
  active.value = false
}
defineExpose({ start, finish })
</script>

<style scoped>
.route-progress {
  position: fixed;
  inset: 0 0 auto;
  height: 2px;
  z-index: 10000;
  pointer-events: none;
  opacity: 0;
}

/* A fast navigation never flashes an indicator. This delay affects paint, not the router. */
.route-progress.is-active {
  opacity: 1;
  transition: opacity 0s 140ms;
}
.route-progress__bar {
  height: 100%;
  background: linear-gradient(90deg, var(--color-accent), var(--color-accent-bright, #5ae0ff));
  transform-origin: left;
}
@media (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .route-progress {
    transition: opacity 140ms ease-out;
  }
  body:not(.reduce-motion) .route-progress.is-active {
    transition: opacity 90ms ease-out 140ms;
  }
  body:not(.reduce-motion) .is-active .route-progress__bar {
    animation: pending 2s cubic-bezier(0.16, 0.75, 0.25, 1) 140ms both;
  }
}
@keyframes pending {
  from {
    transform: scaleX(0.18);
  }
  to {
    transform: scaleX(0.86);
  }
}
</style>
