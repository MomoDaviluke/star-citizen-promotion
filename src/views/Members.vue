<!--
  @file 核心成员视图组件
  @description Cinematic Sci-Fi — 展示团队核心成员信息
  @version 10.0 - Cinematic Sci-Fi
-->

<template>
  <div ref="rootRef" class="members-page">

    <RouteScene
      heading-id="members-title"
      title="飞行员档案"
      eyebrow="机组名册"
      code="CREW ROSTER"
      summary="按姓名、呼号或职责查找公开成员。需要新人指导？先找训练官。"
      image="/images/voyage/training.webp"
      mobile-image="/images/voyage/training-small.webp"
      tone="ice"
    />

    <!-- Stats bar -->
    <section class="members-stats">
      <div class="container">
        <div class="stats-bar">
          <div v-for="stat in memberStats" :key="stat.label" class="stats-bar__item">
            <span class="stats-bar__value font-data">{{ stat.value }}</span>
            <span class="stats-bar__label font-data">{{ stat.label }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 角色筛选栏 -->
    <section ref="directory" id="crew-directory-title" tabindex="-1" class="filter-bar-section" aria-labelledby="crew-directory-heading">
      <div class="container">
        <h2 id="crew-directory-heading">查找队友</h2>
        <form class="crew-query" role="search" @submit.prevent>
          <label for="crew-search">搜索成员</label>
          <input id="crew-search" ref="searchField" v-model="query" type="search" maxlength="80" placeholder="姓名、呼号或职责" autocomplete="off" />
          <button v-if="query" class="filter-btn" type="button" @click="clearSearch">清除关键词</button>
        </form>
        <p v-if="sourceNotice" class="crew-notice" role="status">{{ sourceNotice }}</p>
        <p v-if="roleNotice" class="crew-notice" role="status">{{ roleNotice }}</p>
        <div class="filter-bar" role="group" aria-label="按职责筛选">
          <button
            v-for="role in roleFilters"
            :key="role"
            class="filter-btn"
            :class="{ 'filter-btn--active': activeRole === role }"
            type="button" :aria-pressed="activeRole === role" @click="selectRole(role)"
          >
            {{ role }}
          </button>
        </div>
        <p v-if="!loading && !loadFailed && members.length" class="crew-notice" aria-live="polite">匹配 {{ filteredMembers.length }} 位 · 已载入 {{ members.length }} 位<span v-if="hasMore">，尚有其他页面可查。</span></p>
      </div>
    </section>

    <!-- Member grid -->
    <section class="members-grid-section section">
      <div class="container">
        <p v-if="loading" class="members-empty" role="status">正在读取成员档案…</p>
        <div v-else-if="loadFailed" class="members-empty" role="alert">
          <h3 class="members-empty__title">档案暂时无法读取</h3>
          <button class="filter-btn" type="button" @click="loadMembers()">重新加载</button>
        </div>
        <p v-else-if="!members.length && !hasMore" class="members-empty">暂无活跃成员</p>
        <div v-else-if="!filteredMembers.length" class="members-empty" role="status">
          <p>{{ hasMore ? '已载入的页面没有匹配成员，可继续查下一页。' : '未找到符合条件的成员。' }}</p>
          <button v-if="activeRole !== '全部' || query" type="button" class="filter-btn" @click="resetSearch">清除筛选</button>
        </div>

        <div v-else class="members-grid">
          <div v-for="member in filteredMembers" :key="member.id || member.name" class="member-card">
            <!-- Double-Bezel outer shell -->
            <div class="bezel-shell">
              <!-- Double-Bezel inner core -->
              <div class="bezel-core">
                <!-- Avatar with conic-gradient ring -->
                <div class="member-card__avatar-ring">
                  <div class="member-card__avatar">
                    <img :src="portrait(member)" :alt="member.name" loading="lazy" />
                  </div>
                </div>

                <div class="member-card__info">
                  <h3 class="member-card__name">{{ member.name }}</h3>
                  <span v-if="member.callsign" class="member-card__callsign font-data">{{ member.callsign }}</span>
                  <span class="amber-pill">{{ member.role }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div v-if="hasMore && !loadFailed" class="crew-pagination">
          <p v-if="moreError" role="alert">下一页暂时无法读取，之前的结果还在。</p>
          <button type="button" class="filter-btn" :disabled="loadingMore" @click="loadMembers(true)">{{ loadingMore ? '读取中…' : moreError ? '重新加载下一页' : '加载更多成员' }}</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGSAPReveal } from '@/composables/useGSAPReveal'
import RouteScene from '@/components/common/RouteScene.vue'

const rootRef = ref(null)

let revealCards
// GSAP 滚动入场动画：统计条淡入 + 成员卡片交错
useGSAPReveal(({ reveal, stagger }) => {
  nextTick(() => {
    if (!rootRef.value) return

    // 统计条淡入
    const statsBar = rootRef.value.querySelector('.stats-bar')
    if (statsBar) {
      reveal(statsBar, { animation: 'fadeUp', duration: 0.6 })
    }

    revealCards = () => {
      const grid = rootRef.value?.querySelector('.members-grid')
      if (grid) stagger(grid, '.member-card', { animation: 'scaleIn', duration: 0.6, start: 'top 80%' })
    }
  })
})

const route = useRoute()
const router = useRouter()
const directory = ref(null)
const searchField = ref(null)
const members = ref([])
const loading = ref(true)
const loadFailed = ref(false)
const loadingMore = ref(false)
const moreError = ref(false)
const hasMore = ref(false)
const lastPage = ref(0)
const activeTotal = ref(0)
const source = ref('live')
const roleNotice = ref('')
const activeRole = ref('全部')
const readText = value => typeof value === 'string' ? value.trim().slice(0, 80) : ''
const query = ref(readText(route?.query?.q))
const roles = computed(() => [...new Set(members.value.map(m => m.role).filter(Boolean))])
const roleFilters = computed(() => ['全部', ...new Set([...roles.value, ...(activeRole.value === '全部' ? [] : [activeRole.value])])])
const exampleSource = computed(() => source.value !== 'live')
const sourceNotice = computed(() => source.value === 'fallback'
  ? '名册连接中断，以下是本地示例，不是实时成员。'
  : source.value === 'static' ? '当前为示例名册，不是实时成员。' : '')
const memberStats = computed(() => [
  { value: loading.value || loadFailed.value ? '—' : activeTotal.value, label: exampleSource.value ? '示例成员' : '活跃成员' },
  { value: loading.value || loadFailed.value ? '—' : filteredMembers.value.length, label: '当前展示的核心成员' }
])
const normalized = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().trim()
const filteredMembers = computed(() => {
  const needle = normalized(query.value)
  return members.value.filter(m => (activeRole.value === '全部' || activeRole.value === m.role) &&
    (!needle || [m.name, m.callsign, m.role].some(v => normalized(v).includes(needle))))
})
function portrait(member) {
  return typeof member.avatar === 'string' && /^\/images\/[a-z0-9_./-]+$/i.test(member.avatar)
    && !member.avatar.includes('..') ? member.avatar : '/images/pilots/default-avatar.svg'
}
function applyRole() {
  const requested = readText(route?.query?.role)
  if (requested && !roles.value.includes(requested) && !hasMore.value) {
    activeRole.value = '全部'
    roleNotice.value = '名册中没有这项职责，已显示全部职责。'
  } else {
    activeRole.value = requested || '全部'
    roleNotice.value = requested && !roles.value.includes(requested) ? '当前页尚无这项职责，请继续加载。' : ''
  }
}
watch(() => route?.query?.role, () => { if (!loading.value) applyRole() })
watch(() => route?.query?.q, text => { query.value = readText(text) })
function selectRole(role) {
  activeRole.value = role; roleNotice.value = ''
  if (!route || !router) return
  const params = { ...route.query }; if (role === '全部') delete params.role; else params.role = role
  router.replace({ path: '/members', query: params, hash: route.hash })
}
async function clearSearch() {
  query.value = ''
  if (route?.query?.q) { const params = { ...route.query }; delete params.q; await router.replace({ path: '/members', query: params, hash: route.hash }) }
  await nextTick(); searchField.value?.focus({ preventScroll:true })
}
async function resetSearch() {
  activeRole.value = '全部'; query.value = ''; roleNotice.value = ''
  if (router && route) { const params = { ...route.query }; delete params.q; delete params.role
    await router.replace({ path: '/members', query: params, hash: route.hash }) }
  await nextTick(); searchField.value?.focus({ preventScroll:true })
}
async function loadMembers(append = false) {
  if (loadingMore.value || (append && (!hasMore.value || loading.value))) return
  if (append) loadingMore.value = true; else loading.value = true
  moreError.value = false; loadFailed.value = false
  const page = append ? lastPage.value + 1 : 1
  try {
    const { dataService } = await import('@/services/dataService')
    const result = await dataService.getMembers({ status: 'active', limit: 200, page })
    const records = Array.isArray(result) ? result : result?.data
    const pageSource = ['fallback','static'].includes(result?.source) ? result.source : 'live'
    if (!Array.isArray(records) || result?.success === false || (append && pageSource !== 'live'))
      throw new Error('Roster unavailable')
    const active = records.filter(m => m && typeof m.name === 'string' && (m.status === undefined || m.status === 'active'))
    const combined = append ? [...members.value, ...active] : active
    const distinct = new Set()
    const next = combined.filter(m => {
      const key = m.id ?? (m.name + '|' + (m.callsign ?? '') + '|' + (m.role ?? ''))
      if (distinct.has(key)) return false
      distinct.add(key); return true
    })
    if (append && result?.pagination?.hasMore && next.length === members.value.length && active.length) throw new Error('Repeated page')
    members.value = next; source.value = pageSource; lastPage.value = page
    hasMore.value = pageSource === 'live' && records.length > 0 && result?.pagination?.hasMore === true
    const count = Number(result?.pagination?.total)
    activeTotal.value = pageSource === 'live' && active.length === records.length && Number.isSafeInteger(count) && count >= next.length ? count : next.length
    if (!append || route?.query?.role) applyRole()
  } catch {
    if (append) moreError.value = true
    else { members.value = []; loadFailed.value = true; hasMore.value = false; activeTotal.value = 0; source.value = 'live' }
  } finally {
    loading.value = false; loadingMore.value = false
  }
  await nextTick()
  if (!append) revealCards?.()
}
onMounted(() => loadMembers())
</script>

<style scoped>
/* Ice paper keeps directory data readable below the photographic header. */
.members-page {
  --color-text-heading: #173543;
  --color-text-dim: #3a5866;
  --color-accent: #006071;
  --color-highlight: #805015;
  --color-border: #8faab4;
  --color-border-hover: #a8c0c7;
  --color-bg-glass: #ffffffc9;
  --color-bg-card: #f9fdfe;
  --color-bg-deep: #ddecf0;
  color: #173543;
  background: radial-gradient(at 90% 8%, #f4fbfc 0, transparent 56%), #e5eff2;
}
.members-stats { padding-top: clamp(1.2rem, 4vw, 3rem); }

/* ── Stats Bar ── */
.stats-bar {
  display: flex;
  gap: var(--space-8);
  padding: var(--space-5) var(--space-6);
  background: var(--color-bg-glass);
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-2xl);
}

.stats-bar__item {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
  text-align: center;
}

.stats-bar__value {
  font-size: var(--text-2xl);
  font-weight: 700;
  color: var(--color-text-heading);
  letter-spacing: -0.02em;
}

.stats-bar__label {
  font-size: var(--text-xs);
  color: var(--color-accent);
  letter-spacing: 0.15em;
  text-transform: uppercase;
}

/* ── Double-Bezel Card ── */
.bezel-shell {
  background: var(--color-bg-glass);
  border: 1px solid var(--color-border-hover);
  border-radius: var(--radius-2xl);
  padding: 6px;
  transition: border-color var(--duration-normal) var(--ease-out),
              box-shadow var(--duration-normal) var(--ease-out),
              transform var(--duration-normal) var(--ease-out);
}

.member-card:hover .bezel-shell {
  border-color: rgba(74, 158, 255, 0.3);
  box-shadow: 0 0 32px rgba(74, 158, 255, 0.15), 0 0 60px rgba(74, 158, 255, 0.06), 0 8px 32px rgba(0, 0, 0, 0.4);
  transform: translateY(-8px);
}

.bezel-core {
  background: var(--color-bg-card);
  border-radius: calc(var(--radius-2xl) - 4px);
  padding: var(--space-6);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-4);
}

/* ── Member Grid ── */
.members-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-5);
}

/* ── Avatar ring ── */
.member-card__avatar-ring {
  position: relative;
  width: 100px;
  height: 100px;
  border-radius: 50%;
  padding: 3px;
  background: conic-gradient(
    from 0deg,
    var(--color-accent),
    rgba(74, 158, 255, 0.3) 20%,
    transparent 40%,
    var(--color-highlight),
    rgba(255, 179, 0, 0.3) 70%,
    transparent 80%,
    var(--color-accent)
  );
  filter: drop-shadow(0 0 8px rgba(74, 158, 255, 0.3)) drop-shadow(0 0 16px rgba(255, 179, 0, 0.15));
}

.member-card__avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  overflow: hidden;
  background: var(--color-bg-deep);
}

.member-card__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* ── Member Info ── */
.member-card__info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
}

.member-card__name {
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-text-heading);
  margin-bottom: 0;
  letter-spacing: -0.01em;
}

.member-card__callsign {
  font-size: var(--text-xs);
  color: var(--color-accent);
  letter-spacing: 0.15em;
}

.amber-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 12px;
  font-family: var(--font-data);
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-highlight);
  border: 1px solid rgba(255, 179, 0, 0.3);
  border-radius: 999px;
  background: rgba(255, 179, 0, 0.1);
}

/* ── Responsive ── */
@media (max-width: 1024px) {
  .members-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .stats-bar {
    flex-wrap: wrap;
    gap: var(--space-5);
  }

  .stats-bar__item {
    flex: 0 0 calc(50% - var(--space-4));
  }
}

@media (max-width: 768px) {
  .members-grid {
    grid-template-columns: 1fr;
  }

  .stats-bar__value {
    font-size: var(--text-xl);
  }
}

/* ── Filter Bar ── */
.filter-bar-section {
  padding: var(--space-6) 0;
}

.filter-bar {
  display: flex;
  gap: var(--space-2);
  flex-wrap: wrap;
  justify-content: center;
}

.filter-btn {
  min-height: 44px;
  padding: 6px 16px;
  font-family: var(--font-data);
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-text-dim);
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  cursor: pointer;
  transition: all var(--duration-normal) var(--ease-out);
}

.filter-btn:hover {
  color: var(--color-accent);
  border-color: var(--color-accent);
}

.filter-btn--active {
  color: #fff;
  background: var(--color-accent);
  border-color: var(--color-accent);
}

.filter-btn:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) {
  .bezel-shell { transition: none; }
  .member-card:hover .bezel-shell { transform: none; }
}

/* ═══ 空状态 UI ═══ */
.members-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--space-16) var(--space-4);
  text-align: center;
}

.members-empty__title {
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 600;
  color: var(--color-text-heading);
  margin-bottom: var(--space-2);
}
.filter-bar-section { scroll-margin-top:calc(var(--header-h,64px) + 16px); }
.filter-bar-section h2 { margin:0 0 .6rem; text-align:center; font-size:clamp(1.3rem,2vw,2rem); }
.crew-query,.crew-pagination { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:.65rem; margin:.65rem 0 1rem; }
.crew-query input { min-width:0; width:min(19rem,100%); min-height:44px; border:1px solid #557480; border-radius:4px; padding:.6rem .9rem; background:#fff; color:#172f3b; font:inherit; }
.crew-query input:focus-visible,.filter-bar-section:focus-visible { outline:3px solid #276f80; outline-offset:3px; }
.crew-notice,.crew-pagination p { text-align:center; line-height:1.6; color:#36535f; }
.crew-pagination { margin-top:1.25rem; flex-direction:column; }
.members-empty .filter-btn { margin-top:.65rem; }
@media(max-width:480px){.crew-query label { width:100%; text-align:center; }}
</style>
