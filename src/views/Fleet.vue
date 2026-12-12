<template>
  <div class="fleet-gallery">
    <RouteScene
      heading-id="fleet-title"
      title="舰队展厅"
      eyebrow="第四舰队"
      code="SHIP HANGAR"
      summary="从单座舰船到深空远征船，浏览第四舰队的在役舰船与任务分工。"
      image="/images/dockyard/hangar-wide.webp"
      mobile-image="/images/dockyard/hangar-mobile.webp"
      tone="steel"
    />
    <div class="explore-sheet">
      <div class="hangar-stripe">
        <dl class="fleet-gallery__facts" aria-label="舰队概况">
          <div v-for="stat in fleetStats" :key="stat.label">
            <dt>{{ stat.label }}</dt>
            <dd class="stats-bar__value">{{ stat.value }}</dd>
          </div>
        </dl>
      </div>

      <section
        class="fleet-gallery__collection sheet-wrap"
        aria-labelledby="fleet-collection-title"
      >
        <div class="fleet-gallery__section-head sheet-heading">
          <h2 id="fleet-collection-title">舰船目录</h2>
          <p class="filter-status" aria-live="polite" aria-atomic="true">
            <span :key="activeCategory" class="filter-status__count">
              {{ filteredShips.length }}
            </span>
            艘舰船
            <span v-if="activeCategory !== '全部'" class="filter-status__category">
              · {{ activeCategory }}
            </span>
          </p>
        </div>
        <div class="filter-group sheet-tools" role="group" aria-label="舰船类别">
          <button
            v-for="category in categories"
            :key="category"
            type="button"
            class="filter-btn"
            :aria-pressed="activeCategory === category"
            @click="selectCategory(category)"
          >
            <span class="filter-btn__label">{{ category }}</span>
          </button>
        </div>

        <TransitionGroup
          v-if="filteredShips.length"
          name="fleet-arrival"
          tag="div"
          class="ship-grid"
          ref="shipGrid"
        >
          <ShipCard
            v-for="(ship, index) in filteredShips"
            :key="ship.slug"
            :ship="ship"
            :data-fleet-ship="ship.slug"
            @click.capture="rememberOrigin($event, ship.slug)"
            :style="{ '--fleet-entry-delay': Math.min(index, 4) * 18 + 'ms' }"
          />
        </TransitionGroup>
        <div v-else class="empty-state">
          <h3>未找到匹配舰船</h3>
          <p>当前分类下暂无在役舰船，请切换其他分类查看。</p>
          <button type="button" class="filter-btn sheet-button" @click="selectCategory('全部')">
            查看全部舰队
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
<script setup>
import RouteScene from '@/components/common/RouteScene.vue'
import '@/styles/exploration.css'
import { computed, onMounted, ref } from 'vue'
import shipDatabase, { shipList, getCategories } from '../data/shipDatabase.js'
import ShipCard from '../components/fleet/ShipCard.vue'

const shipGrid = ref(null)

function rememberOrigin(event, slug) {
  // A new tab should not alter the current list's history or focus.
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  try {
    window.history.replaceState({ ...window.history.state, fleetOrigin: slug }, '')
  } catch {
    // Browser restrictions on history writes should never block navigation.
  }
}

onMounted(() => {
  const { fleetOrigin, ...state } = window.history.state ?? {}
  if (!fleetOrigin) return
  try {
    window.history.replaceState(state, '')
  } catch {
    // Focus restoration still works when the marker could not be consumed.
  }
  const cards = shipGrid.value?.$el?.querySelectorAll('[data-fleet-ship]') ?? []
  const origin = Array.from(cards).find(card => card.dataset.fleetShip === fleetOrigin)
  // Let Vue Router restore the entry's viewport; do not scroll away from it on focus.
  origin?.focus({ preventScroll: true })
})

const categories = computed(() => ['全部', ...getCategories()])
const savedCategory = window.history.state?.fleetCategory
const activeCategory = ref(categories.value.includes(savedCategory) ? savedCategory : '全部')

// 只记在当前列表的历史条目里。返回时恢复筛选，新访问从“全部”开始；不改 URL 或路由滚动信息。
function selectCategory(category) {
  if (category === activeCategory.value) return
  activeCategory.value = category
  try {
    window.history.replaceState({ ...window.history.state, fleetCategory: category }, '')
  } catch {
    // 浏览器限制写入历史记录时，仍可在当前页切换类别。
  }
}

const ships = computed(() => shipList.map(slug => ({ ...shipDatabase[slug], slug })))
const fleetStats = computed(() => {
  const manufacturers = new Set(ships.value.map(ship => ship.manufacturer.split('·')[0].trim()))
  return [
    { value: ships.value.length, label: '在役舰船' },
    { value: categories.value.length - 1, label: '舰船类别' },
    { value: manufacturers.size, label: '制造商' }
  ]
})
const filteredShips = computed(() =>
  activeCategory.value === '全部'
    ? ships.value
    : ships.value.filter(ship => ship.category === activeCategory.value)
)
</script>
<style scoped>
.explore-sheet {
  --paper: #e6edf3;
  --signal: #204f78;
  --rule: #b3c7d9;
}
.hangar-stripe {
  color: #eaf9ff;
  background: #244361;
}
.fleet-gallery__facts {
  width: var(--sheet-width);
  margin: auto;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding-block: 1.4rem;
}
.fleet-gallery__facts > div {
  display: flex;
  flex-direction: row-reverse;
  justify-content: center;
  align-items: baseline;
  gap: 0.8rem;
}
.fleet-gallery__facts > div + div {
  border-inline-start: 1px solid #68819c;
}
.fleet-gallery__facts dt {
  font-size: 0.88rem;
}
.stats-bar__value {
  color: #8ff3ff;
  font: 600 1.85rem/1.2 var(--font-mono);
  margin: 0;
}
.filter-status {
  font-size: 0.9rem;
  color: var(--secondary);
}
.filter-status__count {
  color: var(--signal);
  font: 600 1.3rem/1.2 var(--font-mono);
}
.filter-group {
  margin-bottom: 1.7rem;
}
.ship-grid {
  --exp-ink: var(--ink);
  --exp-muted: var(--secondary);
  --exp-paper: #d3e4ef;
  --exp-accent: var(--signal);
  --exp-line: #c6d5e1;
  --exp-surface: var(--surface);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(1rem, 2vw, 1.65rem);
}
.ship-grid .ship-card {
  border-radius: 0;
  box-shadow: 0 9px 23px -15px #13344940;
}
.ship-grid .ship-card:focus {
  outline: 2px solid var(--signal);
  outline-offset: 4px;
}
.ship-grid :deep(.ship-card__image) {
  overflow: hidden;
}
.ship-grid :deep(.ship-card__content) {
  gap: 0.55rem;
}
.ship-grid :deep(.ship-card__role) {
  font-size: 0.9rem;
}
.ship-grid :deep(.ship-card__specs) {
  color: var(--ink);
}
.ship-grid :deep(.ship-card__more) {
  font-size: 0.88rem;
}
.empty-state {
  background: var(--surface);
  padding: 1.5rem;
}
.empty-state p {
  margin-block: 0.75rem;
}
@media (max-width: 1020px) {
  .ship-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 635px) {
  .ship-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .fleet-gallery__facts {
    padding-block: 1rem;
  }
  .fleet-gallery__facts > div {
    flex-direction: column-reverse;
    align-items: center;
    gap: 0.22rem;
  }
  .fleet-gallery__facts dt {
    font-size: 0.8rem;
  }
  .stats-bar__value {
    font-size: 1.5rem;
  }
  .filter-group {
    margin-bottom: 1.1rem;
  }
}
.filter-group .filter-btn:active,
.ship-grid .ship-card:active {
  box-shadow: 0 0 0 2px var(--signal);
}
@media (prefers-reduced-motion: no-preference) {
  .filter-group .filter-btn:active {
    translate: 0 1px;
  }
  body:not(.reduce-motion) .fleet-arrival-enter-active {
    animation: fleet-arrival 240ms cubic-bezier(0.18, 0.82, 0.22, 1) both;
    animation-delay: var(--fleet-entry-delay, 0ms);
  }
  body:not(.reduce-motion) .fleet-arrival-move {
    transition: transform 220ms cubic-bezier(0.2, 0.75, 0.26, 1);
  }
  body:not(.reduce-motion) .filter-status__count {
    display: inline-block;
    animation: fleet-count 180ms ease-out;
  }
}
@keyframes fleet-arrival {
  from {
    transform: translateY(0.9rem);
    opacity: 0.66;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
@keyframes fleet-count {
  from {
    transform: translateY(0.35em);
    opacity: 0.62;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
</style>
