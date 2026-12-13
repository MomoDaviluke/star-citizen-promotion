<template>
  <nav class="flight-journey" aria-label="本页航线">
    <ol>
      <li v-for="[id, label, path] in stops" :key="id">
        <a :href="'#' + id" :aria-current="currentStop === id ? 'location' : undefined">
          <span class="beacon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
              <path :d="path" />
            </svg>
          </span>
          <span class="stop-name">{{ label }}</span>
        </a>
      </li>
    </ol>
  </nav>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

const currentStop = ref('')
function syncLocation() {
  currentStop.value = window.location.hash.slice(1)
}
onMounted(() => {
  syncLocation()
  window.addEventListener('hashchange', syncLocation)
})
onUnmounted(() => window.removeEventListener('hashchange', syncLocation))

// 顺序和章节标题一致。使用真正的页内链接，允许复制、开新标签、前进和后退。
const stops = [
  ['flight-launch', '启航', 'M3 10 21 3l-7 18-3-8-8-3zm8 3L21 3M4 20l3-3'],
  ['crew-activities', '新人训练', 'm2 9 10-5 10 5-10 5-10-5zm4 2v6l6 3 6-3v-6m4-2v7'],
  ['featured-vessel', '舰船图鉴', 'M2 7c4-2 7-1 10 1 3-2 6-3 10-1v12c-4-2-7-1-10 1-3-2-6-3-10-1V7zm10 1v12'],
  ['enlist', '加入舰队', 'M5 21V4c6-4 8 4 15 0v10c-7 4-9-4-15 0']
]
</script>

<style scoped>
.flight-journey {
  --beacon: clamp(2.4rem, 4.2vw, 3.1rem);
  --journal-accent: #064e60;
  --track: #64a4ae;
  color: #123745;
  background: linear-gradient(var(--journal-night) 50%, #e1eff2 50%);
}
ol {
  width: var(--journal-width);
  margin: auto;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  position: relative;
}
ol::before {
  content: '';
  position: absolute;
  inset: 50% 12.5% auto;
  height: 2px;
  margin-top: -1px;
  background: var(--track);
}
li {
  position: relative;
}
li:not(:last-child)::after {
  content: '';
  position: absolute;
  right: -4px;
  top: calc(50% - 4px);
  width: 8px;
  height: 8px;
  border: solid var(--track);
  border-width: 2px 2px 0 0;
  transform: rotate(45deg);
  pointer-events: none;
}
a {
  display: grid;
  justify-items: center;
  align-items: center;
  grid-template-rows: 2.1rem var(--beacon) 2.1rem;
  font: 600 clamp(0.82rem, 1.25vw, 1rem)/1.3 var(--exp-sans);
  color: inherit;
  text-decoration: none;
}
.stop-name {
  grid-row: 3;
}
.beacon {
  grid-row: 2;
  width: var(--beacon);
  height: var(--beacon);
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #123448;
  box-shadow: 0 0 0 1px var(--track), 0 0 0 5px #78c5d018;
  color: var(--journal-cyan);
}
svg {
  width: 52%;
  stroke-linejoin: round;
  stroke-linecap: round;
}
a:is(:hover, :focus-visible, [aria-current='location']) {
  text-decoration: underline;
  text-underline-offset: 4px;
}
a:is(:hover, :focus-visible, [aria-current='location']) .beacon {
  background: var(--journal-amber);
  color: #102d3c;
  box-shadow: 0 0 0 3px #102d3c;
}
.flight-journey a:focus-visible {
  outline-offset: -2px;
}
@media (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .beacon {
    transition: background-color 160ms ease-out, color 160ms ease-out, box-shadow 160ms ease-out,
      scale 340ms cubic-bezier(.2, .85, .25, 1.5);
  }
  body:not(.reduce-motion) a:is(:hover, :focus-visible) .beacon {
    scale: 1.1;
  }
}
@media (max-width: 480px) {
  ol {
    width: calc(100% - 1rem);
  }
}
</style>
