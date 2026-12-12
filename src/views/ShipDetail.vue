<!--
  @file 舰船详情页组件
  @description 展示单艘舰船的详细信息，包括大图、参数规格、基本参数、舰船描述和系统状态。
  @version 1.0 - 初始版本
-->

<template>
  <div ref="rootRef" class="ship-detail-page explore-sheet">
    <!-- 加载状态 -->
    <div v-if="!ship" class="loading-state">
      <div class="loading-spinner"></div>
      <p class="font-data">数据加载中 · LOADING...</p>
    </div>

    <!-- 未找到舰船 -->
    <div v-else-if="ship.notFound" class="not-found-state">
      <span class="sheet-code">SHIP ARCHIVE</span>
      <h1>舰船数据未找到</h1>
      <p>该舰船尚未录入舰队数据库</p>
      <button class="btn-back sheet-button" @click="goBack">返回舰队 · BACK TO FLEET</button>
    </div>

    <!-- 舰船详情内容 -->
    <template v-else>
      <!-- 顶部导航 -->
      <nav class="detail-nav" aria-label="舰船详情导航">
        <div class="ship-width">
          <button class="nav-back" @click="goBack">
            <span class="nav-back__arrow">←</span>
            <span>返回舰队 · FLEET</span>
          </button>
          <div class="nav-breadcrumb font-data">
            <span>舰队 · FLEET</span>
            <span class="breadcrumb-sep">/</span>
            <span class="breadcrumb-current">{{ ship.name }}</span>
          </div>
        </div>
      </nav>

      <!-- 主图区域 -->
      <section class="ship-hero" aria-labelledby="ship-name">
        <div class="ship-hero__bg">
          <img
            :src="ship.image"
            :alt="ship.name"
            width="1820"
            height="1024"
            loading="eager"
            fetchpriority="high"
            decoding="async"
          />
        </div>
        <div class="ship-hero__content">
          <div class="ship-hero__top-meta">
            <span class="ship-hero__badge">{{ ship.category }} / {{ ship.categoryEn }}</span>
            <span class="ship-hero__registry font-data">{{ shipRegistry }}</span>
          </div>
          <h1 class="ship-hero__name" id="ship-name">{{ ship.name }}</h1>
          <p class="ship-hero__manufacturer font-data">{{ ship.manufacturer }}</p>
          <p class="ship-hero__role">{{ ship.role }}</p>

          <div class="ship-hero__data-strip">
            <div v-for="item in heroDataStrip" :key="item.label" class="data-strip__item">
              <span class="data-strip__label font-data">{{ item.label }}</span>
              <span class="data-strip__value font-data">{{ item.value }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 核心参数 -->
      <section class="ship-specs">
        <div class="ship-width">
          <h2 class="book-label">核心参数</h2>
          <div class="specs-grid">
            <div v-for="spec in ship.specs" :key="spec.label" class="spec-item">
              <div class="spec-item__header">
                <span class="spec-item__label font-data">{{ spec.label }}</span>
                <span class="spec-item__value font-data">{{ spec.value }}%</span>
              </div>
              <div class="spec-bar-lg">
                <div class="spec-bar-lg__fill" :style="{ width: spec.value + '%' }"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 详细信息 -->
      <section class="ship-info">
        <div class="ship-width">
          <div class="info-grid">
            <!-- 左侧：基本参数 -->
            <div class="info-panel">
              <h2 class="book-label">基本参数</h2>
              <div class="info-table">
                <div v-for="item in ship.details" :key="item.label" class="info-row">
                  <span class="info-row__label font-data">{{ item.label }}</span>
                  <span class="info-row__value">{{ item.value }}</span>
                </div>
              </div>
            </div>

            <!-- 右侧：舰船描述 -->
            <div class="info-panel">
              <h2 class="book-label">舰船档案</h2>
              <div class="ship-description">
                <p v-for="(para, i) in ship.description" :key="i">{{ para }}</p>
              </div>

              <!-- 状态指示灯 -->
              <div class="status-indicators">
                <h3>
                  系统状态
                  <small>舰档记录，非实时数据</small>
                </h3>
                <div class="status-grid">
                  <div v-for="status in ship.systemStatus" :key="status.label" class="status-item">
                    <i :class="'indicator-' + status.level" aria-hidden="true"></i>
                    <span class="status-item__label font-data">{{ status.label }}</span>
                    <span class="status-item__value font-data">{{ status.value }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 同类型舰船推荐 -->
      <section v-if="relatedShips.length" class="related-ships">
        <div class="ship-width">
          <h2 class="book-label">更多舰船</h2>
          <div class="related-grid">
            <RouterLink
              v-for="rShip in relatedShips"
              :key="rShip.slug"
              :to="`/fleet/${rShip.slug}`"
              class="related-card"
            >
              <div class="related-card__image">
                <img
                  :src="rShip.image"
                  :alt="rShip.name"
                  width="400"
                  height="225"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div class="related-card__info">
                <span class="related-card__category font-data">{{ rShip.categoryEn }}</span>
                <h3 class="related-card__name">{{ rShip.name }}</h3>
                <p class="related-card__role">{{ rShip.role }}</p>
              </div>
              <div class="related-card__arrow" aria-hidden="true">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </div>
            </RouterLink>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getShipBySlug, shipList } from '../data/shipDatabase.js'
import '@/styles/exploration.css'
import { useGSAPReveal } from '@/composables/useGSAPReveal'
import shipDatabase from '../data/shipDatabase.js'

const route = useRoute()
const router = useRouter()
const ship = ref(null)
const rootRef = ref(null)

// GSAP 滚动入场动画：参数条填充 + 区块揭示
useGSAPReveal(({ stagger, barFill }) => {
  nextTick(() => {
    if (!rootRef.value || !ship.value || ship.value.notFound) return

    // 核心参数条从 0 填充到目标值
    const specBars = rootRef.value.querySelectorAll('.spec-bar-lg__fill')
    specBars.forEach(el => {
      const targetWidth = el.style.width
      barFill(el, {
        width: targetWidth,
        duration: 1.2,
        start: 'top 80%'
      })
    })

    // 参数卡片交错揭示
    const specsGrid = rootRef.value.querySelector('.specs-grid')
    if (specsGrid) {
      stagger(specsGrid, '.spec-item', {
        animation: 'scaleIn',
        stagger: 0.1,
        duration: 0.6
      })
    }

    // 信息面板交错揭示
    const infoGrid = rootRef.value.querySelector('.info-grid')
    if (infoGrid) {
      stagger(infoGrid, '.info-panel', {
        animation: 'fadeUp',
        stagger: 0.15,
        duration: 0.7
      })
    }
  })
})

/**
 * 根据路由 slug 加载舰船数据
 * 若 slug 不存在，则返回 notFound 标记用于展示空状态
 */
function loadShip() {
  const slug = route.params.slug
  const found = getShipBySlug(slug)
  ship.value = found || { notFound: true }
}

/**
 * 返回舰队列表页
 */
function goBack() {
  // 只退回当前详情紧邻的本站舰队列表，直达或从其他页面进入时仍打开新列表。
  const state = router.options.history.state
  const previous = state?.back
  if (
    state?.current === route.fullPath &&
    typeof previous === 'string' &&
    previous.startsWith('/') &&
    !previous.startsWith('//') &&
    router.resolve(previous).name === '舰队展示'
  ) {
    router.back()
    return
  }
  router.push({ name: '舰队展示' })
}

/**
 * 同类型舰船推荐 — 排除当前舰船，取同 category 的最多 3 艘
 * 若同类型不足 3 艘，用其他类型补齐
 */
const relatedShips = computed(() => {
  if (!ship.value || ship.value.notFound) return []
  const currentSlug = route.params.slug
  const sameCategory = shipList
    .filter(slug => slug !== currentSlug && shipDatabase[slug].category === ship.value.category)
    .map(slug => ({ slug, ...shipDatabase[slug] }))
  // 同类型不足时用其他类型补齐
  if (sameCategory.length >= 3) return sameCategory.slice(0, 3)
  const others = shipList
    .filter(slug => slug !== currentSlug && shipDatabase[slug].category !== ship.value.category)
    .map(slug => ({ slug, ...shipDatabase[slug] }))
  return [...sameCategory, ...others].slice(0, 3)
})

/**
 * 生成舰船注册号，用于 Hero 装饰性数据展示
 * 格式：REG-4F-XXX，取舰船名首字母大写并补齐至 3 位
 */
const shipRegistry = computed(() => {
  if (!ship.value || ship.value.notFound) return 'REG-4F-???'
  const prefix = ship.value.name
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X')
  return `REG-4F-${prefix}`
})

/**
 * Hero 底部快速数据条：船员、长度、战斗评级
 * 从 details 数组中按中文标签提取，缺失时显示 --
 */
const heroDataStrip = computed(() => {
  if (!ship.value || ship.value.notFound) return []
  const find = key => ship.value.details.find(d => d.label.includes(key))?.value || '--'
  return [
    { label: 'CREW', value: find('船员') },
    { label: 'LENGTH', value: find('长度') },
    { label: 'RATING', value: find('战斗评级') }
  ]
})

// 首次加载
loadShip()

// slug 变化时重新加载（支持同页切换）
watch(() => route.params.slug, loadShip)
</script>

<style scoped>
.ship-detail-page {
  --paper: #e6eef4;
  --signal: #165675;
  --rule: #b2c9d8;
  --dock-gutter: max(var(--gutter), calc((100% - var(--exp-width)) / 2));
  min-height: calc(100svh - var(--header-h));
}
.loading-state,
.not-found-state {
  display: grid;
  place-content: center;
  justify-items: center;
  text-align: center;
  min-height: 55svh;
  gap: 1rem;
  padding: 2rem;
}
.ship-width {
  width: var(--sheet-width);
  margin-inline: auto;
}
.detail-nav {
  background: #193850;
  color: #dceefa;
  border-bottom: 1px solid #69869b66;
}
.detail-nav .ship-width {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1.25rem;
  padding-block: 0.38rem;
}
.nav-back {
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: #9ff5ff;
  font-size: 0.85rem;
}
.nav-back:hover {
  color: white;
  text-decoration: underline;
  text-underline-offset: 0.26rem;
}
.detail-nav .nav-back:focus-visible {
  outline-color: #9ff5ff;
}
.nav-breadcrumb {
  display: flex;
  gap: 0.7rem;
  font-size: 0.78rem;
}
.ship-hero {
  display: grid;
  grid-template-columns: minmax(0, 0.83fr) minmax(0, 1.4fr);
  align-items: center;
  gap: clamp(1.9rem, 4vw, 4.4rem);
  padding: clamp(2.5rem, 4vw, 4rem) var(--dock-gutter);
  color: #f2f9ff;
  background:
    linear-gradient(90deg, #bfedff0c 1px, transparent 1px) center/3rem 3rem,
    linear-gradient(#bfedff0c 1px, transparent 1px) center/3rem 3rem,
    linear-gradient(115deg, #183652, #3b6093);
  border-bottom: 3px solid #8de6f1;
}
.ship-hero__bg {
  grid-column: 2;
  grid-row: 1;
  position: relative;
  padding: 0.5rem;
  border: 1px solid #a7cbe2a6;
  background: #e3f8ff12;
}
.ship-hero__bg::after,
.ship-hero__bg::before {
  content: '';
  position: absolute;
  width: 2.5rem;
  height: 2.5rem;
  color: #8fe7f9;
}
.ship-hero__bg::after {
  inset: auto -1px -1px auto;
  border-bottom: 2px solid;
  border-right: 2px solid;
}
.ship-hero__bg::before {
  inset: -1px auto auto -1px;
  border-top: 2px solid;
  border-left: 2px solid;
}
.ship-hero__bg img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16/9;
  object-fit: contain;
  background: #142842;
}
.ship-hero__content {
  grid-row: 1;
  grid-column: 1;
}
.ship-hero__top-meta {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}
.ship-hero__badge {
  font: 600 0.72rem/1.5 var(--exp-sans);
  color: #193850;
  background: #ffcc83;
  padding: 0.2rem 0.5rem;
}
.ship-hero__registry,
.ship-hero__manufacturer {
  color: #c4daef;
  font-size: 0.83rem;
}
.ship-hero .ship-hero__name {
  font: 680 clamp(2.45rem, 4vw, 4.4rem)/1.07 var(--exp-sans);
  letter-spacing: -0.045em;
  margin: 0.8rem 0 0.55rem;
}
.ship-hero__role {
  font-size: 1rem;
  color: #edf8ff;
  line-height: 1.65;
  margin-top: 0.85rem;
}
.ship-hero__data-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
  border-top: 1px solid #80a2c0;
  margin-top: 1.45rem;
  padding-top: 1rem;
}
.data-strip__item {
  display: grid;
  gap: 0.22rem;
}
.data-strip__label {
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: #d1e4f1;
}
.data-strip__value {
  font-size: clamp(1rem, 1.4vw, 1.35rem);
  font-weight: 600;
  color: #93f5ff;
}
.ship-specs,
.related-ships {
  padding-block: clamp(2rem, 3.5vw, 3.8rem);
}
.ship-specs .book-label,
.related-ships .book-label {
  margin-bottom: 1.3rem;
  font-size: clamp(1.5rem, 2vw, 2rem);
}
.specs-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
  gap: 1.2rem 1.75rem;
}
.spec-item__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
}
.spec-item__label {
  font-size: 0.76rem;
  color: var(--secondary);
}
.spec-item__value {
  font-size: 1rem;
  font-weight: 620;
  color: var(--signal);
}
.spec-bar-lg {
  height: 0.42rem;
  background: #c3d6df;
  margin-top: 0.5rem;
}
.spec-bar-lg__fill {
  height: 100%;
  background: linear-gradient(90deg, #165675, #0d8794);
}
.ship-info {
  background: white;
  border-block: 1px solid var(--rule);
  padding-block: clamp(2rem, 4vw, 4.6rem);
}
.info-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.88fr) minmax(0, 1.18fr);
  gap: clamp(1.8rem, 5vw, 6rem);
}
.info-panel .book-label {
  font-size: 1.5rem;
  margin-bottom: 1.25rem;
}
.info-row,
.status-item {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  border-top: 1px solid #d6e3ec;
  padding: 0.68rem 0;
  font-size: 0.85rem;
}
.info-row__label,
.status-item__label {
  color: var(--secondary);
  font-size: 0.8rem;
}
.info-row__value,
.status-item__value {
  margin-left: auto;
  font-weight: 600;
  text-align: right;
  overflow-wrap: anywhere;
}
.ship-description p {
  font-size: 0.95rem;
  line-height: 1.84;
}
.ship-description p + p {
  margin-top: 1rem;
}
.status-indicators {
  margin-top: 1.6rem;
}
.status-indicators h3 {
  font-size: 1.12rem;
  margin-bottom: 0.75rem;
}
.status-indicators small {
  font-size: 0.7rem;
  color: var(--secondary);
  margin-left: 0.5rem;
  font-weight: 400;
}
.status-item i {
  width: 0.48rem;
  height: 0.48rem;
  border-radius: 50%;
  background: #b52e33;
}
.status-item .indicator-green {
  background: #13725c;
}
.status-item .indicator-yellow {
  background: #ab5b05;
}
.related-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.35rem;
}
.related-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-content: start;
  background: white;
  color: var(--ink);
  border: 1px solid var(--rule);
}
.related-card:hover {
  border-color: var(--signal);
  color: var(--signal);
}
.related-card__image {
  grid-column: 1/-1;
}
.related-card__image img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16/9;
  object-fit: cover;
}
.related-card__info {
  padding: 1rem;
}
.related-card__category {
  font-size: 0.73rem;
  letter-spacing: 0.1em;
  color: var(--signal);
}
.related-card .related-card__name {
  font-size: 1.3rem;
  margin-top: 0.25rem;
}
.related-card__role {
  font-size: 0.87rem;
  color: var(--secondary);
  margin-top: 0.4rem;
}
.related-card__arrow {
  align-self: center;
  color: var(--signal);
  padding-right: 0.85rem;
}
@media (max-width: 900px) {
  .ship-hero {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    gap: 1.5rem;
  }
  .specs-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 700px) {
  .nav-breadcrumb {
    display: none;
  }
  .ship-hero {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 1.25rem;
    padding-block: 1.05rem 1.6rem;
  }
  .ship-hero__bg {
    padding: 0.32rem;
  }
  .ship-hero .ship-hero__name {
    font-size: clamp(2rem, 8.5vw, 3.3rem);
  }
  .ship-hero__role {
    font-size: 0.93rem;
  }
  .ship-hero__data-strip {
    margin-top: 1rem;
    padding-top: 0.75rem;
  }
  .specs-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.1rem;
  }
  .spec-item__header {
    display: grid;
    justify-content: start;
    gap: 0.15rem;
  }
  .info-grid,
  .related-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .status-item__value,
  .status-item__label {
    font-size: 0.75rem;
  }
}
</style>
