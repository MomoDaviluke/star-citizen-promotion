<template>
  <div ref="home" class="home voyage-home">
    <div class="journey-opening">
      <HeroSection id="flight-launch" tabindex="-1" />
      <FlightJourneyNav />
    </div>
    <VoyageActivity />
    <DockyardShowcase />
    <section id="enlist" class="journal-enlist" tabindex="-1" aria-labelledby="enlist-title">
      <picture aria-hidden="true">
        <source media="(max-width:760px)" srcset="/images/sc/briefing-640.webp" />
        <img
          src="/images/sc/briefing-1280.webp"
          alt=""
          width="1280"
          height="720"
          loading="lazy"
          decoding="async"
        />
      </picture>
      <div class="journal-enlist__inner">
        <div>
          <p class="journal-kicker">
            <b aria-hidden="true">03</b>
            加入舰队
            <small aria-hidden="true">ENLIST</small>
          </p>
          <h2 id="enlist-title" data-flight-reveal="journal">
            想一起飞？
            <br />
            加入第四舰队。
          </h2>
        </div>
        <div class="journal-enlist__note">
          <p data-flight-reveal="plate">第一次出航也欢迎。已经申请过了？用提交时保存的私密回执查进度。</p>
          <div class="journal-enlist__actions">
            <RouterLink
              class="journal-action journal-action--solid"
              to="/join"
              @click="trackEvent('application_form_start', { source: 'home_cta' })"
            >
              申请加入
              <span aria-hidden="true">↗</span>
            </RouterLink>
            <RouterLink class="journal-action journal-action--line" to="/application-status">
              查询申请进度
              <span aria-hidden="true">→</span>
            </RouterLink>
          </div>
          <button
            v-if="!showRecruiter"
            ref="recruiterButton"
            class="recruiter-trigger"
            type="button"
            aria-label="打开 AI 招募官对话"
            @click="openRecruiter"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              aria-hidden="true"
            >
              <path
                d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"
              />
              <path d="M8 10h8" />
            </svg>
            <span>有疑问？问 AI 招募官</span>
          </button>
        </div>
      </div>
    </section>
    <aside class="journal-notes" aria-label="舰队记录">
      <section v-if="recordedStats.length" class="key-numbers" aria-label="舰队概况">
        <h2>舰队记录</h2>
        <dl>
          <div v-for="item in recordedStats" :key="item.label" class="key-number">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}</dd>
          </div>
        </dl>
      </section>
      <details class="atlas-fold">
        <summary>翻阅星图笔记 · 火星</summary>
        <HomeWorldsSection :planet-data="planetData" />
      </details>
    </aside>
    <RecruiterTerminal v-if="recruiterMounted" :is-open="showRecruiter" @close="closeRecruiter" />
  </div>
</template>

<script setup>
import '@/styles/voyage-journal.css'
import VoyageActivity from '@/components/home/VoyageActivity.vue'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { installHomeMotion } from '@/motion/homeMotion'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import DockyardShowcase from '@/components/home/DockyardShowcase.vue'
import { useHomeStore } from '@/stores/homeStore'
import { trackEvent } from '@/services/analyticsService'
import HeroSection from '@/components/home/HeroSection.vue'
import FlightJourneyNav from '@/components/home/FlightJourneyNav.vue'
import HomeWorldsSection from '@/components/home/HomeWorldsSection.vue'

const RecruiterTerminal = defineAsyncComponent(
  () => import('@/components/ai/RecruiterTerminal.vue')
)
const recruiterMounted = ref(false)
const showRecruiter = ref(false)
const recruiterButton = ref(null)
const openRecruiter = () => {
  recruiterMounted.value = true
  showRecruiter.value = true
}
async function closeRecruiter() {
  showRecruiter.value = false
  await nextTick()
  recruiterButton.value?.focus()
}

const store = useHomeStore()
const { planetData } = storeToRefs(store)
const recordFields = [
  ['activePilots', '活跃飞行员'],
  ['totalMissions', '飞行任务'],
  ['activeMembers', '舰队成员'],
  ['activeProjects', '进行中项目']
]
const recordedStats = computed(() =>
  recordFields
    .map(([key, label]) => ({ label, value: store.stats?.summary?.[key] }))
    .filter(item => typeof item.value === 'number' && Number.isFinite(item.value))
)
const home = ref(null)
let release
onMounted(() => {
  release = installHomeMotion(home.value)
  store.fetchHomeData()
})
onBeforeUnmount(() => release?.())
</script>
<style scoped>
/* 四个导航落点共用固定页头的留白；章节本身可接收焦点，不占用 Tab 顺序。 */
:where(#flight-launch, #crew-activities, #featured-vessel, #enlist) {
  scroll-margin-top: var(--header-h);
}
:where(#flight-launch, #crew-activities, #featured-vessel, #enlist):focus-visible {
  outline: 2px solid var(--journal-accent);
  outline-offset: -3px;
  box-shadow: none;
}

/* 由舰库冷调蓝图转入暖色招募页，照片与文字分区，避免画面压暗。 */
.voyage-home .journal-enlist,
.voyage-home .journal-notes {
  --paper: #f3ede1;
  --journal-ink: #172937;
  --journal-muted: #465760;
  --journal-accent: #13576a;
  --journal-signal: #98430e;
  --journal-rule: #b8b5aa;
  color: var(--journal-ink);
  background: var(--paper);
}
.journal-enlist {
  position: relative;
}
.journal-enlist::before {
  content: '';
  position: absolute;
  bottom: calc(100% - 1px);
  left: 0;
  width: 37%;
  height: clamp(0.8rem, 1.5vw, 1.6rem);
  background: var(--paper);
  clip-path: polygon(0 0, calc(100% - 1.8rem) 0, 100% 100%, 0 100%);
  pointer-events: none;
}
@media (min-width: 761px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .journal-enlist::before {
    transform-origin: left;
    transform: scaleX(calc(.72 + .28 * var(--enlist-seam, 1)));
  }
  body:not(.reduce-motion) .journal-enlist picture img {
    translate: calc(1.8% * (var(--enlist-seam, 1) - 1)) 0;
    scale: 1.04;
  }
}
.journal-enlist picture {
  overflow: hidden;
  position: absolute;
  inset: 0 0 0 45%;
  display: block;
  background: #cc7232;
  clip-path: polygon(16% 0, 100% 0, 100% 100%, 0 100%);
}
.journal-enlist img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% center;
  clip-path: polygon(calc(16% + 6px) 0, 100% 0, 100% 100%, 6px 100%);
}
.journal-enlist__inner {
  width: var(--journal-width);
  margin: auto;
  position: relative;
  padding-block: clamp(3.3rem, 6vw, 6.4rem);
  display: grid;
  grid-template-columns: 44% 1fr;
}
.journal-enlist__inner > div {
  grid-column: 1;
}
.journal-enlist h2 {
  color: inherit;
  font: 700 clamp(2.25rem, 3.9vw, 4.6rem)/1.22 var(--exp-sans);
  letter-spacing: -0.025em;
  margin: 0;
}
.journal-enlist__note {
  max-width: 23rem;
  font-size: 1rem;
  line-height: 1.8;
  color: var(--journal-muted);
  margin-top: 1rem;
  text-wrap: pretty;
}
.journal-enlist__note > p {
  margin: 0;
}
.journal-enlist__actions {
  display: flex;
  align-items: center;
  gap: 1rem 1.4rem;
  flex-wrap: wrap;
  margin-top: 1.55rem;
}
.journal-enlist .journal-action--solid {
  color: #fff;
  background: #123f50;
}
.journal-enlist .journal-action--solid:hover {
  background: #0c5c73;
}
.journal-enlist .journal-action--solid:focus-visible {
  background: #123f50;
  outline-color: #fff;
}
.voyage-home .journal-notes {
  background: #e7dfce;
  border-top: 1px solid #d5c9b4;
  padding-block: 1.6rem 1.35rem;
}
.key-numbers,
.atlas-fold {
  width: var(--journal-width);
  margin: auto;
}
.key-numbers {
  display: flex;
  align-items: center;
  gap: 1rem clamp(2rem, 5vw, 5rem);
  flex-wrap: wrap;
  padding-bottom: 1.35rem;
}
.key-numbers h2 {
  color: inherit;
  font: 650 1.1rem var(--exp-sans);
  margin: 0;
}
.key-numbers dl {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  flex: 1 1 37rem;
  gap: 1rem;
}
.key-number {
  font-size: 0.85rem;
  color: var(--journal-muted);
  border-left: 1px solid var(--journal-rule);
  padding-left: 1.2rem;
}
.key-number dd {
  margin: 0.22rem 0 0;
  color: var(--journal-accent);
  font: 600 1.55rem/1.2 var(--journal-mono);
  overflow-wrap: anywhere;
}
.key-numbers + .atlas-fold {
  padding-top: 0.55rem;
  border-top: 1px solid var(--journal-rule);
}
.atlas-fold > summary {
  padding-block: 0.75rem;
  min-height: 46px;
  width: fit-content;
  cursor: pointer;
  color: var(--journal-ink);
  font-size: 0.93rem;
  font-weight: 600;
}
.atlas-fold > summary:hover {
  color: var(--journal-accent);
}
.recruiter-trigger {
  margin-top: .8rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: 48px;
  min-height: 48px;
  padding: 0.55rem 1rem;
  background: #0c293a;
  border: 1px solid #5994a7;
  box-shadow: 0 5px 18px #020b1399;
  border-radius: 2rem;
  color: var(--journal-ice);
  cursor: pointer;
}
.recruiter-trigger svg {
  color: var(--journal-cyan);
}
.recruiter-trigger:is(:hover, :focus-visible) {
  border-color: var(--journal-cyan);
  background: #123c4f;
}
@media (max-width: 960px) {
  .journal-enlist__inner {
    grid-template-columns: 49% 1fr;
  }
  .journal-enlist picture {
    left: 50%;
  }
  .journal-enlist__actions {
    gap: 0.75rem;
  }
}
@media (max-width: 760px) {
  .journal-enlist::before {
    display: none;
  }
  .journal-enlist picture {
    position: static;
    height: clamp(11rem, 54vw, 22rem);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 0 88%);
  }
  .journal-enlist img {
    clip-path: polygon(0 0, 100% 0, 100% calc(100% - 4px), 0 calc(88% - 4px));
  }
  .journal-enlist__inner {
    display: block;
    padding-block: 1rem 2.75rem;
  }
  .journal-enlist h2 {
    font-size: clamp(2rem, 8vw, 3.25rem);
  }
  .journal-enlist__note {
    max-width: 29rem;
    font-size: 0.96rem;
    margin-top: 0.8rem;
  }
  .journal-enlist__actions {
    gap: 1rem;
    margin-top: 1.2rem;
  }
  .key-numbers {
    display: block;
  }
  .key-numbers dl {
    margin-top: 1.1rem;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .key-number {
    padding-left: 0.85rem;
  }
}
</style>
