<template>
  <nav ref="journey" class="flight-journey" aria-label="本页航线">
    <ol :style="{ '--journey-progress': reduced ? undefined : reading / (stops.length - 1) }">
      <li v-for="[id, label, path] in stops" :key="id">
        <a :href="'#' + id"
          :data-reading="stops[reading][0] === id ? 'true' : undefined"
          @click="lock(id)" :aria-current="currentStop === id ? 'location' : undefined">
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
  <nav class="chapter-rail" aria-label="章节进度" :data-visible="railVisible ? 'true' : 'false'"
    :aria-hidden="railVisible ? undefined : 'true'">
    <a v-for="([id, label], i) in stops" :key="id" :href="'#' + id" :aria-label="label"
      :tabindex="railVisible ? undefined : -1" :data-reading="reading === i ? 'true' : undefined"
      @click="lock(id)">0{{ i + 1 }}</a>
  </nav>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'

const currentStop = ref('')
function syncLocation() {
  currentStop.value = window.location.hash.slice(1)
}
const journey = ref(null)
const reading = ref(0)
const past = ref(false)
const desktop = ref(false)
const reduced = ref(false)
const railVisible = computed(() => desktop.value && past.value)
const wide = window.matchMedia?.('(min-width: 961px) and (hover: hover) and (pointer: fine)')
const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
let railObserver, chapters, classes, timer, locked

function unlock() {
  clearTimeout(timer)
  locked?.classList.remove('is-chapter-locked')
  locked = null
}
function lock(id) {
  unlock()
  if (reduced.value) return
  locked = document.getElementById(id)
  if (!locked) return
  locked.classList.add('is-chapter-locked')
  timer = setTimeout(unlock, 420)
}
function syncMode() {
  desktop.value = !!wide?.matches
  reduced.value = preference?.matches || document.body.classList.contains('reduce-motion')
  if (reduced.value) unlock()
}
function observeChapters() {
  chapters?.disconnect()
  // A narrow reading band at 35% of viewport height, in either scroll direction.
  const line = Math.round(innerHeight * .35)
  chapters = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) reading.value = stops.findIndex(([id]) => id === entry.target.id)
    }
  }, { rootMargin: `-${line}px 0px -${innerHeight - line - 1}px 0px` })
  for (const [id] of stops) {
    const section = document.getElementById(id)
    if (section) chapters.observe(section)
  }
}
onMounted(() => {
  syncLocation()
  syncMode()
  window.addEventListener('hashchange', syncLocation)
  wide?.addEventListener?.('change', syncMode)
  preference?.addEventListener?.('change', syncMode)
  if (typeof MutationObserver === 'function') {
    classes = new MutationObserver(syncMode)
    classes.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  }
  if (typeof IntersectionObserver !== 'function') return
  railObserver = new IntersectionObserver(([entry]) => {
    past.value = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0
  }, { rootMargin: '0px 0px 10000px' })
  railObserver.observe(journey.value)
  observeChapters()
  window.addEventListener('resize', observeChapters)
})
onUnmounted(() => {
  unlock()
  window.removeEventListener('hashchange', syncLocation)
  window.removeEventListener('resize', observeChapters)
  wide?.removeEventListener?.('change', syncMode)
  preference?.removeEventListener?.('change', syncMode)
  classes?.disconnect()
  chapters?.disconnect()
  railObserver?.disconnect()
})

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
ol::before, ol::after {
  content: '';
  position: absolute;
  inset: 50% 12.5% auto;
  height: 2px;
  margin-top: -1px;
  background: var(--track);
}
ol::after {
  background: #28d5ec;
  transform: scaleX(var(--journey-progress, 0));
  transform-origin: left;
  pointer-events: none;
}
.flight-journey [data-reading='true'] .beacon { outline: 2px solid #39c2cf; }
li {
  z-index: 1;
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
.flight-journey a {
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
.chapter-rail {
  display: none;
  pointer-events: none;
  position: fixed;
  z-index: calc(var(--z-header) - 2);
  right: .5rem;
  top: 50%;
  translate: 0 -50%;
  background: #102d3cf2;
  border: 1px solid #73adbf;
  border-radius: 1.25rem;
  padding: .25rem;
}
.chapter-rail a {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2.5rem;
  color: #d0edf4;
  font: 600 .75rem monospace;
  text-decoration: none;
}
.chapter-rail a:is([data-reading='true'], :hover, :focus-visible) {
  color: #ffbf70;
  box-shadow: inset 2px 0 currentColor;
}
@media (min-width: 961px) and (hover: hover) and (pointer: fine) {
  .chapter-rail[data-visible='true'] { display: grid; pointer-events: auto; }
}
@media (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) ol::after { transition: transform 300ms ease-out; }
}
</style>
