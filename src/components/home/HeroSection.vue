<template>
  <section class="hero-section journal-cover" data-flight-skip aria-labelledby="voyage-title">
    <div class="journal-cover__copy">
      <p class="journal-cover__identity">
        <svg width="30" height="16" viewBox="0 0 30 16" fill="currentColor" aria-hidden="true">
          <path d="M0 16 8 0h5L5 16zm9 0L17 0h5l-8 16zm9 0L26 0h4l-8 16z" />
        </svg>
        <strong>第四舰队</strong>
        <span aria-hidden="true">/</span>
        《星际公民》玩家组织
      </p>
      <h1 id="voyage-title">
        下一次出航，
        <br />
        <em>
          一起飞
          <span>。</span>
        </em>
      </h1>
      <p class="journal-cover__intro">看看舰船与活动，找一群一起飞的队友。</p>
      <div class="journal-cover__actions">
        <RouterLink to="/join" class="journal-action journal-action--solid">
          申请加入
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M3 12h17m-7-7 7 7-7 7" />
          </svg>
        </RouterLink>
        <RouterLink to="/projects" class="journal-action journal-action--outline">
          看看舰队活动
          <svg
            width="17"
            height="17"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            aria-hidden="true"
          >
            <path d="m4 16 12-12M5 4h11v11" />
          </svg>
        </RouterLink>
      </div>
    </div>
    <figure class="journal-photo" :class="{ 'is-briefing': briefing }">
      <div ref="aperture" class="scene-aperture">
        <picture
          v-for="id in frames"
          :key="id"
          :aria-hidden="id !== index ? 'true' : undefined"
          :class="{
            'is-opening': opening && id === index && !direction,
            'is-incoming': id !== index,
            'from-previous': id !== index && pending.delta < 0,
            'is-ready': id === pending?.id && pending.ready
          }"
        >
          <source media="(max-width: 760px)" :srcset="scenes[id].mobile" />
          <img
            :src="scenes[id].image"
            :srcset="scenes[id].sources"
            width="1920"
            height="1080"
            sizes="(max-width:760px) 100vw, 76vw"
            :alt="id === index ? (briefing ? briefingAlt : scenes[id].alt) : ''"
            decoding="async"
            fetchpriority="high"
            @animationend="opening = false"
            @animationcancel="opening = false"
            @load="onPhotoLoaded(id, $event.target)"
            @error="rejectFrame(id)"
          />
        </picture>
        <FlightWindow v-if="showWindow" @ready="briefing = true" />
      </div>
      <svg class="orbit" viewBox="0 0 760 620" fill="none" stroke="currentColor" aria-hidden="true">
        <g transform="rotate(-26 390 310)">
          <ellipse
            cx="390"
            cy="310"
            rx="382"
            ry="236"
            stroke-opacity=".36"
            stroke-dasharray="280 24 470 600 150 44"
          />
          <ellipse
            cx="390"
            cy="310"
            rx="398"
            ry="252"
            stroke-opacity=".52"
            stroke-dasharray="1 10"
          />
          <path d="M75 444l-6 5m26 12-7 7m28 8-4 5m391-396 2-7m24 13 3-9m27 16 2-6" />
          <circle cx="390" cy="546" r="3" fill="currentColor" />
          <circle cx="390" cy="546" r="8" opacity=".65" />
        </g>
      </svg>
      <figcaption>
        <a href="#crew-activities" class="log-link">
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            aria-hidden="true"
          >
            <path d="m3 4 6 6 6-6m-12 5 6 6 6-6" />
          </svg>
          航行志
          <span lang="en" aria-hidden="true">FLIGHT LOG</span>
        </a>
        <span class="journal-photo__rail" aria-hidden="true"></span>
        <span class="scene-info" aria-live="polite" aria-atomic="true" :aria-busy="!!pending">
          <span class="scene-index">
            {{ ordinal(index + 1) }}
            <span>/ {{ ordinal(scenes.length) }}</span>
          </span>
          <span
            :key="index"
            class="scene-name"
            :class="{
              'from-next': direction === 1,
              'from-previous': direction === -1
            }"
          >
            {{ scene.title }}
            <small>
              {{
                failed
                  ? '加载失败，请重试'
                  : briefing
                    ? '出航简报 · 场景演绎'
                    : '《星际公民》场景配图'
              }}
            </small>
          </span>
        </span>
        <span class="scene-controls">
          <button type="button" aria-label="上一张场景" @click="move(-1)">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m13 3-7 7 7 7" />
            </svg>
          </button>
          <button type="button" aria-label="下一张场景" @click="move(1)">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m7 3 7 7-7 7" />
            </svg>
          </button>
        </span>
      </figcaption>
    </figure>
  </section>
</template>

<script>
// Tab-local, in memory only: navigating back to Home must not restart the opening.
let introSeen = false
</script>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { RouterLink } from 'vue-router'
import FlightWindow from './FlightWindow.vue'

// Only request the next responsive picture after a manual action.
const scenes = [
  {
    title: '轨道晨曦',
    image: '/images/sc/expedition-1920.webp',
    mobile: '/images/sc/expedition-mobile.webp',
    sources: '/images/sc/expedition-1056.webp 1056w, /images/sc/expedition-1920.webp 1920w',
    alt: '阳光越过星球边缘，照亮深空中一艘大型舰船的甲板。'
  },
  {
    title: '港区远眺',
    image: '/images/voyage/port-wide.webp',
    mobile: '/images/voyage/port-mobile.webp',
    sources: '/images/voyage/port-medium.webp 780w, /images/voyage/port-wide.webp 1180w',
    alt: '飞行员站在舱门旁，望向停机坪、港区和远处悬停的舰船。'
  },
  {
    title: '机库暮光',
    image: '/images/dockyard/hangar-wide.webp',
    mobile: '/images/dockyard/hangar-mobile.webp',
    sources: '/images/dockyard/hangar-medium.webp 1000w, /images/dockyard/hangar-wide.webp 1672w',
    alt: '夕阳从敞开的机库照入，舰船停泊在四号泊位。'
  }
]
const aperture = ref(null)
const index = ref(0)
const pending = ref(null)
const failed = ref(false)
const direction = ref(0)
const scene = computed(() => scenes[index.value])
const frames = computed(() => (pending.value ? [index.value, pending.value.id] : [index.value]))
const ordinal = value => String(value).padStart(2, '0')
const briefingAlt = '从轨道日出的舰影退入舷窗，三名队友围桌查看出航简报。场景演绎，非活动实拍。'
const showWindow = ref(false)
const briefing = ref(false)
const motionAllowed = () =>
  window.matchMedia?.('(prefers-reduced-motion: no-preference)')?.matches &&
  !document.body.classList.contains('reduce-motion')
const opening = ref(!introSeen && motionAllowed())
introSeen = true
let untouched = true

function onPhotoLoaded(id, image) {
  if (pending.value?.id === id) return reveal(id, image)
  // The first, high-priority image is useful by itself, even if this enhancement fails.
  if (id !== 0 || !untouched || !opening.value) return
  untouched = false
  if (motionAllowed() && !navigator.connection?.saveData) showWindow.value = true
}

function move(delta) {
  untouched = false
  // A pending gallery request must not remove an already-visible cabin. This
  // also prevents a late-loading cabin from appearing on top of a manual shot.
  if (!briefing.value) showWindow.value = false
  failed.value = false
  const from = pending.value?.id ?? index.value
  const id = (from + delta + scenes.length) % scenes.length
  pending.value = id === index.value ? null : { id, delta, ready: false }
}

function rejectFrame(id) {
  if (id !== pending.value?.id) return
  pending.value = null
  failed.value = true
}

// Leave the last decoded frame and its caption intact until the requested photo is ready.
// A later click supersedes the request, not the visible photo or the focused button.
async function reveal(id, image) {
  const request = pending.value
  if (request?.id !== id || request.ready) return
  const current = () => request === pending.value && aperture.value?.contains(image)
  try {
    await image.decode?.()
  } catch {
    if (current() && !image.naturalWidth) rejectFrame(id)
  }
  if (!current()) return
  request.ready = true
  await nextTick()
  if (!current()) return
  // Reduced motion has no animation. Changing preference cancels one already in flight.
  const fade = image.parentElement.getAnimations?.().find(a => a.animationName?.includes('dissolve'))
  if (fade) await fade.finished.catch(() => {})
  if (!current()) return
  showWindow.value = false
  briefing.value = false
  direction.value = request.delta
  index.value = id
  pending.value = null
}
</script>

<style scoped>
.journal-cover {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto;
  align-items: center;
  overflow: hidden;
  min-height: clamp(36rem, min(52vw, 88svh), 54rem);
  background: radial-gradient(ellipse at 12% 0, #102939 0%, transparent 48%), var(--journal-night);
  border-bottom: 1px solid var(--journal-rule);
}
.journal-cover::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(circle, #94c9e04a 0.7px, transparent 1px);
  background-size: 30px 30px;
  mask-image: linear-gradient(155deg, #000, transparent 50%);
}
.journal-cover__copy,
.journal-photo {
  width: var(--journal-width);
  margin: auto;
}
.journal-cover__copy {
  position: relative;
  z-index: 1;
  padding-block: clamp(4rem, 7vw, 8rem) clamp(2.7rem, 5vw, 6rem);
}
.journal-cover__identity {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  color: var(--journal-muted);
  font-size: 0.86rem;
  font-weight: 500;
  letter-spacing: 0.11em;
  margin: 0 0 1.5rem;
}
.journal-cover__identity :is(strong, svg) {
  color: var(--journal-cyan);
}
.journal-cover__identity span {
  margin-inline: 0.1rem -0.25rem;
  color: #7996ab;
}
h1 {
  font: 750 clamp(3.25rem, 5.85vw, 6rem)/1.13 var(--exp-sans);
  letter-spacing: -0.04em;
  color: var(--journal-ice);
  margin: 0;
}
h1 em {
  font-size: 1.12em;
  font-style: normal;
  color: var(--journal-cyan);
}
h1 span {
  color: var(--journal-amber);
}
.journal-cover__intro {
  font: 400 clamp(0.96rem, 1.32vw, 1.18rem)/1.75 var(--exp-sans);
  letter-spacing: 0.05em;
  margin: clamp(1.05rem, 1.7vw, 1.75rem) 0 0;
  color: var(--journal-muted);
}
.journal-cover__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-top: clamp(1.35rem, 2.6vw, 2.5rem);
}
.scene-aperture {
  display: block;
  position: absolute;
  inset: 0 0 0 24%;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent, #000 30%);
}
.scene-aperture::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background:
    linear-gradient(0deg, var(--journal-night), #060f1a77 20%, transparent 45%),
    linear-gradient(90deg, #060f1acc, transparent 34%);
}
picture {
  display: block;
  position: absolute;
  inset: 0;
}
.is-incoming {
  z-index: 1;
  opacity: 0;
}
.is-incoming.is-ready {
  opacity: 1;
}
img {
  display: block;
  height: 100%;
  width: 100%;
  object-fit: cover;
  object-position: 47% 48%;
}
.orbit {
  position: absolute;
  right: -3%;
  top: -5%;
  width: 57%;
  height: 96%;
  color: #b4ecfd;
  opacity: 0.7;
  pointer-events: none;
}
.is-briefing .orbit {
  opacity: 0;
}
figcaption,
.log-link,
.scene-controls,
.scene-controls button,
.scene-info {
  display: flex;
  align-items: center;
}
figcaption {
  position: relative;
  gap: clamp(1.2rem, 2.25vw, 2.65rem);
  padding-block: 1rem clamp(1.8rem, 3.15vw, 3.3rem);
}
.log-link {
  gap: 0.75rem;
  min-height: 46px;
  color: var(--journal-ice);
  text-decoration: none;
  font-size: 0.82rem;
  letter-spacing: 0.1em;
}
.log-link :is(svg, span) {
  color: var(--journal-cyan);
}
.log-link span {
  font: 0.7rem/1.3 var(--journal-mono);
  letter-spacing: 0.18em;
}
.log-link:hover {
  color: var(--journal-cyan);
}
.journal-photo__rail {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, var(--journal-cyan) 1.8rem, var(--journal-rule) 1.8rem);
}
.scene-info {
  gap: 1.2rem;
}
.scene-index {
  font: 500 1.3rem/1 var(--journal-mono);
  color: var(--journal-cyan);
}
.scene-index span {
  margin-left: 0.35rem;
  font-size: 0.8rem;
  color: #a1baca;
}
.scene-name {
  font-size: 0.9rem;
  line-height: 1.4;
  letter-spacing: 0.12em;
}
.scene-name small {
  display: block;
  font-size: 0.66rem;
  letter-spacing: 0.04em;
  color: #a1baca;
  margin: 0.18rem 0 0 -0.45em;
}
.scene-controls {
  gap: 0.45rem;
}
.scene-controls button {
  justify-content: center;
  width: 46px;
  height: 46px;
  background: #071724c9;
  border: 1px solid #4b687a;
  transition:
    background-color 180ms,
    border-color 180ms;
}
.scene-controls svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  width: 19px;
}
.scene-controls button:is(:hover, :focus-visible) {
  color: var(--journal-cyan);
  background: #133244;
  border-color: currentColor;
}
@media (prefers-reduced-motion: no-preference) {
  body.reduce-motion .scene-controls button {
    transition: none;
  }
  body:not(.reduce-motion) .is-opening img {
    animation: approach 2.9s cubic-bezier(0.2, 0.58, 0.2, 1) both;
  }
  body:not(.reduce-motion) .is-briefing .orbit {
    transition: opacity 700ms 560ms;
  }
  body:not(.reduce-motion) .is-incoming.is-ready {
    animation: dissolve 680ms cubic-bezier(.18, .76, .24, 1);
  }
  .is-incoming.from-previous {
    --scene-offset: -4%;
  }
  body:not(.reduce-motion) .scene-name:is(.from-next, .from-previous) {
    animation: caption-arrival 190ms ease-out;
  }
  .scene-name.from-previous {
    --cue-offset: -6px;
  }
}
@keyframes approach {
  from {
    transform: scale(1.075) translate(-1.1%, 0.6%);
  }
  to {
    transform: none;
  }
}
@keyframes dissolve {
  from {
    opacity: 0;
    transform: translateX(var(--scene-offset, 4%)) scale(1.1);
  }
  76% {
    opacity: 1;
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes caption-arrival {
  from {
    transform: translateX(var(--cue-offset, 6px));
    opacity: 0.75;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
@media (max-width: 1000px) {
  h1 {
    font-size: 5.9vw;
  }
  .journal-cover__intro {
    max-width: 12em;
  }
  .journal-cover__actions {
    gap: 0.55rem;
  }
  .journal-cover__actions a {
    padding-inline: 0.85rem;
  }
}
@media (max-width: 760px) {
  .journal-cover {
    --photo-height: clamp(16rem, 75vw, 24rem);
    min-height: 0;
    background: var(--journal-night);
  }
  .scene-aperture {
    inset: 0 0 auto;
    height: var(--photo-height);
    mask-image: linear-gradient(180deg, #000 54%, transparent 100%);
  }
  .scene-aperture::after {
    background: linear-gradient(0deg, var(--journal-night), transparent 40%);
  }
  .orbit {
    inset: 0 0 auto auto;
    width: 82%;
    height: var(--photo-height);
  }
  .journal-cover__copy {
    padding-block: calc(var(--photo-height) - 2.6rem) 1.7rem;
  }
  .journal-cover__identity {
    font-size: 0.75rem;
    gap: 0.45rem;
    margin-bottom: 0.72rem;
    letter-spacing: 0.05em;
  }
  .journal-cover__identity svg {
    width: 22px;
  }
  h1 {
    font-size: clamp(2.6rem, 11.6vw, 4rem);
    line-height: 1.14;
  }
  .journal-cover__intro {
    margin-top: 0.85rem;
    max-width: unset;
    font-size: 0.91rem;
    letter-spacing: 0.01em;
  }
  .journal-cover__actions {
    margin-top: 1.2rem;
    gap: 0.7rem;
  }
  .journal-cover__actions a {
    padding-inline: clamp(0.68rem, 3.2vw, 1.3rem);
  }
  .log-link,
  .journal-photo__rail {
    display: none;
  }
  figcaption {
    border-top: 1px solid var(--journal-rule);
    padding-block: 0.85rem 1.1rem;
    gap: 0.55rem;
    justify-content: flex-start;
    column-gap: clamp(1rem, 5vw, 1.8rem);
  }
  /* Keep the fixed recruiter clear of the gallery controls on short phones. */
  .scene-controls {
    order: -1;
  }
  .scene-info {
    gap: 0.65rem;
  }
  .scene-index {
    font-size: 1rem;
  }
  .scene-controls button {
    width: 44px;
    height: 44px;
  }
}
@media (max-width: 400px) {
  .scene-index span {
    display: block;
    margin: 0.2rem 0 0;
  }
}
@media (max-width: 355px) {
  .journal-cover__actions {
    gap: 0.4rem;
  }
  .journal-cover__actions a {
    font-size: 0.85rem;
    gap: 0.4rem;
  }
  .scene-info {
    gap: 0.45rem;
  }
  .scene-name small {
    font-size: 0.6rem;
  }
}
@media (min-width: 761px) and (max-height: 760px) {
  figcaption {
    padding-right: max(0px, calc(9rem - var(--exp-gutter)));
  }
}
</style>
