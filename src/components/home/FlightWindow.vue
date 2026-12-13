<template>
  <!-- The cutout follows the actual bevels of the three panes in the flight deck artwork. -->
  <svg
    class="flight-window"
    :class="{ 'is-developed': loaded, 'is-developing': loaded && !settled }"
    @animationend.self="settled = true"
    @animationcancel.self="settled = true"
    viewBox="0 0 1536 1024"
    preserveAspectRatio="xMaxYMin slice"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <mask :id="glass" maskUnits="userSpaceOnUse" x="0" y="0" width="1536" height="1024">
        <rect width="1536" height="1024" fill="white" />
        <path
          class="glass"
          fill="black"
          d="M631 156L662 121 864 85 817 282 763 279 740 233 636 214Z
             M933 71Q943 53 969 49L1140 0H1181L1270 284Q1281 317 1268 351L1250 400Q1243 421 1217 424H1070Q1038 385 989 424L917 424Q894 421 882 395L865 350Q859 337 867 312Z
             M1252 0H1536V419L1467 421Q1424 370 1357 419Q1317 410 1325 364L1334 311Z"
        />
      </mask>
    </defs>
    <image
      :href="art"
      :mask="'url(#' + glass + ')'"
      width="1536"
      height="1024"
      preserveAspectRatio="none"
      @load="begin"
    />
  </svg>
</template>

<script setup>
import { ref, useId } from 'vue'

const emit = defineEmits(['ready'])
const glass = useId()
const loaded = ref(false)
const settled = ref(false)
const requested = performance.now()
const art = window.matchMedia('(max-width: 760px)').matches
  ? '/images/flight-window/crew-flightdeck-mobile.webp'
  : '/images/flight-window/crew-flightdeck.webp'

function begin() {
  // Don't start a late cut after the user has moved on, even on slow connections.
  if (loaded.value || performance.now() - requested > 800 || document.hidden) return
  loaded.value = true
  emit('ready')
}
</script>

<style scoped>
.flight-window {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0;
  transform-origin: 67% 22%;
}
.glass {
  opacity: 0.16;
}
.is-developed {
  opacity: 1;
}
@media (max-width: 760px) {
  .flight-window {
    transform-origin: 62% 21%;
  }
}
@media (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .is-developing {
    animation: passage 2.95s both;
  }
  body:not(.reduce-motion) .is-developing .glass {
    animation: adapt 2.95s both;
  }
}
@keyframes passage {
  0%,
  22% {
    transform: scale(3.15);
    opacity: 0;
  }
  30% {
    opacity: 0.04;
    transform: scale(2.86);
    animation-timing-function: cubic-bezier(0.16, 0.42, 0.5, 1);
  }
  49% {
    opacity: 1;
    transform: scale(1.46);
    animation-timing-function: cubic-bezier(0.18, 0.6, 0.2, 1);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
@keyframes adapt {
  0%,
  37% {
    opacity: 1;
  }
  82%,
  100% {
    opacity: 0.16;
  }
}
</style>
