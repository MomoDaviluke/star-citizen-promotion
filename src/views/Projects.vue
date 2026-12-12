<template>
  <div class="projects-page">
    <RouteScene
      heading-id="projects-title"
      title="活动项目"
      eyebrow="第四舰队"
      code="OPERATIONS"
      summary="从新人训练到深空远征，按项目状态查阅舰队的行动记录。"
      image="/images/sc/transit-1760.webp"
      mobile-image="/images/sc/transit-mobile.webp"
      tone="ice"
    />
    <div class="explore-sheet">
      <section class="sheet-wrap projects-content" aria-labelledby="project-filters">
        <div class="project-index">
          <h2 id="project-filters"><span id="logs-heading" tabindex="-1" :aria-describedby="missingRecord ? 'log-missing' : undefined">项目目录</span></h2>
          <div class="filter-bar sheet-tools" role="group" aria-label="项目状态">
            <button
              v-for="filter in statusFilters"
              :key="filter"
              type="button"
              class="filter-btn"
              :class="{ 'filter-btn--active': activeFilter === filter }"
              :aria-pressed="activeFilter === filter"
              @click="selectFilter(filter)"
            >
              {{ filter }}
              <span aria-hidden="true">{{ filterCount(filter) }}</span>
            </button>
          </div>
          <RouterLink to="/calendar" class="sheet-link">
            查看活动日历
            <span aria-hidden="true">↗</span>
          </RouterLink>
        </div>
        <div class="projects-grid">
          <p v-if="missingRecord" id="log-missing" role="status">这条记录暂未收录，已展示全部活动。</p>
          <p class="project-count" aria-live="polite">
            {{ activeFilter }} · {{ filteredProjects.length }} 项记录
          </p>
          <article v-for="project in filteredProjects" :id="project.slug" :key="project.slug" class="project-card" :class="{ 'is-linked': fragment === project.slug }" :aria-labelledby="project.slug + '-title'" tabindex="-1">
            <div class="project-card__header">
              <span class="project-card__date">{{ project.date }}</span>
              <span class="project-status" :class="'tag--' + project.status">
                {{ getProjectStatusLabel(project.status) }}
              </span>
            </div>
            <div class="project-card__copy">
              <h3 :id="project.slug + '-title'" class="project-card__name">{{ project.name }}</h3>
              <p class="project-card__desc">{{ project.description }}</p>
              <div class="project-card__meta">
                <span class="project-card__meta-item">{{ project.type }}</span>
                <span class="project-card__meta-item">{{ project.members }} 人参与</span>
              </div>
              <nav v-if="project.slug === trainingProject?.slug" class="training-next" aria-label="训练记录的下一步">
                <RouterLink class="sheet-link" :to="{ path: '/members', query: { role: '训练官' }, hash: '#crew-directory-title' }">找训练官 <span aria-hidden="true">→</span></RouterLink>
                <RouterLink class="sheet-link" to="/calendar">查看活动日程 <span aria-hidden="true">↗</span></RouterLink>
              </nav>
            </div>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>
<script setup>
import { RouterLink, useRoute, useRouter } from 'vue-router'
import RouteScene from '@/components/common/RouteScene.vue'
import '@/styles/exploration.css'
import { ref, computed, watch } from 'vue'
import { projectCatalog, trainingProject } from '@/data/projectCatalog'
import { getProjectStatusLabel } from '@/utils/labelMaps'

const projects = ref(projectCatalog)

// 状态筛选
const statusFilters = ['全部', '进行中', '规划中', '已完成']
const statusMap = { 全部: null, 进行中: 'active', 规划中: 'planning', 已完成: 'completed' }
const activeFilter = ref('全部')
const route = useRoute()
const router = useRouter()
const fragment = computed(() => route?.hash?.slice(1) || '')
const linkedRecord = computed(() => projectCatalog.find(p => p.slug === fragment.value))
const missingRecord = computed(() => Boolean(fragment.value && !linkedRecord.value && !['main-content','logs-heading','project-filters'].includes(fragment.value)))
watch(fragment, slug => { if (slug) activeFilter.value = '全部' })
function selectFilter(filter) {
  activeFilter.value = filter
  if (missingRecord.value || (linkedRecord.value && statusMap[filter] && linkedRecord.value.status !== statusMap[filter]))
    router.replace({ path: '/projects', query: route.query, hash: '' })
}

const filteredProjects = computed(() => {
  const status = statusMap[activeFilter.value]
  if (!status) return projects.value
  return projects.value.filter(p => p.status === status)
})

function filterCount(filter) {
  const status = statusMap[filter]
  return status
    ? projects.value.filter(project => project.status === status).length
    : projects.value.length
}
</script>
<style scoped>
.projects-content {
  display: grid;
  grid-template-columns: minmax(12rem, 0.55fr) minmax(0, 1.9fr);
  gap: clamp(2rem, 5vw, 5rem);
  align-items: start;
}
.project-index {
  position: sticky;
  top: calc(var(--header-h) + 1.5rem);
}
.filter-bar {
  display: grid;
  margin: 1.6rem 0 1rem;
  gap: 0.35rem;
}
.project-index .filter-btn {
  justify-content: space-between;
  min-height: 50px;
}
.filter-btn span {
  font: 500 0.85rem/1 var(--font-mono);
}
.project-count {
  font-size: 0.85rem;
  color: var(--secondary);
  margin-bottom: 1rem;
}
.project-card {
  padding: clamp(1.35rem, 2.15vw, 2.25rem);
  display: grid;
  grid-template-columns: minmax(7rem, 0.52fr) minmax(0, 2fr);
  gap: 1.5rem;
  background: white;
}
.project-card + .project-card {
  border-top: 1px dashed var(--rule);
}
.project-card__header {
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  gap: 0.8rem;
  border-right: 1px solid var(--rule);
}
.project-card__date {
  font: 550 1.05rem/1.5 var(--font-mono);
  color: var(--secondary);
}
.project-status {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.79rem;
  font-weight: 650;
  padding: 0.2rem 0.58rem;
}
.project-status::before {
  content: '';
  width: 0.43rem;
  height: 0.43rem;
  background: currentColor;
  border-radius: 50%;
}
.tag--active {
  background: #def4ed;
  color: #036146;
}
.tag--planning {
  background: #fff0d3;
  color: #88470d;
}
.tag--completed {
  background: #e8edf1;
  color: #40576d;
}
.project-card__desc {
  color: var(--secondary);
  font-size: 0.95rem;
  line-height: 1.75;
  margin-top: 0.5rem;
}
.project-card__meta {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  color: var(--signal);
  margin-top: 0.9rem;
  font-size: 0.82rem;
}
.project-card__meta-item + .project-card__meta-item {
  border-left: 1px solid var(--rule);
  padding-left: 0.8rem;
}
@media (max-width: 800px) {
  .projects-content {
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }
  .project-index {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    position: static;
  }
  .filter-bar {
    display: grid;
    grid-column: 1/-1;
    grid-row: 2;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 1rem 0 0;
  }
  .project-index .filter-btn {
    justify-content: center;
    min-height: 44px;
  }
  .filter-btn span {
    display: none;
  }
  .project-card {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
    padding: 1.15rem;
  }
  .project-card__header {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    border: 0;
  }
  .project-card__date {
    font-size: 0.87rem;
  }
  .project-count {
    margin-bottom: 0.65rem;
  }
}
@media (max-width: 370px) {
  .project-index .filter-btn {
    padding-inline: 0.15rem;
  }
  .project-index .sheet-link {
    font-size: 0.8rem;
    gap: 0.32rem;
  }
}
.project-card.is-linked { border-inline-start:3px solid #2d6c78; }
.project-card:focus-visible,#logs-heading:focus-visible { outline:3px solid #34768b; outline-offset:3px; }
.training-next { display:flex; flex-wrap:wrap; gap:.3rem 1.15rem; margin-top:.75rem; }
.training-next a { min-height:44px; display:inline-flex; align-items:center; }
</style>
