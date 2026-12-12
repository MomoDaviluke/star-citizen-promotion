<template>
  <div class="about-page">
    <RouteScene
      heading-id="about-title"
      title="关于我们"
      eyebrow="第四舰队"
      code="FLEET ARCHIVE"
      summary="从最初的五名飞行员，到今天的第四舰队，出航的故事从这里开始。"
      image="/images/sc/sc-about.jpg"
      tone="warm"
    />
    <div class="explore-sheet">
      <section class="sheet-wrap dossier-section" aria-labelledby="dossier-title">
        <div class="dossier-intro">
          <span class="sheet-code" aria-hidden="true">STELLAR NEXUS</span>
          <h2 id="dossier-title">认识第四舰队</h2>
          <RouterLink class="sheet-link" to="/members">
            看看舰队成员
            <span aria-hidden="true">↗</span>
          </RouterLink>
        </div>
        <div class="dossier-list">
          <article v-for="(item, i) in aboutItems" :key="item.title" class="dossier-card">
            <span class="dossier-card__label" aria-hidden="true">
              {{ String(i + 1).padStart(2, '0') }}
            </span>
            <div>
              <h3>{{ item.title }}</h3>
              <p>{{ item.content }}</p>
            </div>
          </article>
        </div>
      </section>
      <aside class="data-panel" aria-label="档案数据">
        <div class="sheet-wrap">
          <div>
            <strong>档案摘录</strong>
            <small>站内记录，非实时统计</small>
          </div>
          <dl>
            <div v-for="stat in teamMetrics" :key="stat.label">
              <dt>{{ stat.label }}</dt>
              <dd>{{ stat.value }}</dd>
            </div>
          </dl>
        </div>
      </aside>
      <section class="sheet-wrap timeline-section" aria-labelledby="history-title">
        <div>
          <span class="sheet-code" aria-hidden="true">FLIGHT LOG</span>
          <h2 id="history-title">发展历程</h2>
          <RouterLink to="/projects" class="sheet-link">
            浏览舰队活动
            <span aria-hidden="true">→</span>
          </RouterLink>
        </div>
        <ol class="timeline">
          <li v-for="item in timeline" :key="item.date" class="timeline-node">
            <span class="timeline-node__date">{{ item.date }}</span>
            <div>
              <h3>{{ item.title }}</h3>
              <p>{{ item.desc }}</p>
            </div>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import RouteScene from '@/components/common/RouteScene.vue'
import '@/styles/exploration.css'

const teamMetrics = ref([
  { value: '128', label: 'ACTIVE MEMBERS' },
  { value: '47', label: 'MISSIONS' },
  { value: '36', label: 'SHIPS' },
  { value: '87%', label: 'WIN RATE' }
])

const aboutItems = ref([
  {
    title: '我们的使命',
    content:
      '打造星际公民中最专业、最有凝聚力的战队。我们追求卓越的团队协作，在每一次任务中展现专业素养。'
  },
  {
    title: '我们的文化',
    content:
      '开放、包容、互助。无论你是新手还是老兵，都能在这里找到属于自己的位置，与志同道合的飞行员一起成长。'
  },
  {
    title: '我们的优势',
    content:
      '完善的指挥体系、丰富的任务经验、专业的训练计划。从商船护航到大规模舰队战，我们都能胜任。'
  }
])

const timeline = ref([
  {
    date: '2020.03',
    title: '战队成立',
    desc: '五名志同道合的飞行员在 Stanton 星系相遇，决定组建战队。'
  },
  {
    date: '2020.09',
    title: '首次大规模行动',
    desc: '组织 30 人舰队完成首次商船护航任务，确立了战队的核心作战模式。'
  },
  { date: '2021.06', title: '成员突破 50', desc: '战队规模持续扩大，建立了完善的招募和培训体系。' },
  {
    date: '2022.01',
    title: '舰队编制完成',
    desc: '完成主力舰队编制，涵盖战斗、运输、采矿、侦察四大类别。'
  },
  {
    date: '2023.08',
    title: '百人里程碑',
    desc: '活跃成员突破 100 人，成为星际公民社区中最具影响力的战队之一。'
  },
  {
    date: '2024.12',
    title: '新征程',
    desc: '持续扩展行动范围，探索 Pyro 星系，开启战队发展的新篇章。'
  }
])
</script>
<style scoped>
.explore-sheet {
  --paper: #f5efe5;
  --ink: #2f2826;
  --secondary: #5a5046;
  --signal: #91451b;
  --rule: #cabba9;
}
.dossier-section,
.timeline-section {
  display: grid;
  grid-template-columns: minmax(0, 0.75fr) minmax(0, 1.55fr);
  gap: clamp(1.4rem, 5vw, 6rem);
}
.dossier-section .sheet-link,
.timeline-section .sheet-link {
  margin-top: 1.1rem;
}
.dossier-card,
.timeline-node {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: clamp(1rem, 2vw, 2rem);
  align-items: start;
}
.dossier-card + .dossier-card {
  margin-top: 1.45rem;
  padding-top: 1.45rem;
  border-top: 1px solid var(--rule);
}
.dossier-card__label,
.timeline-node__date {
  color: var(--signal);
  font: 500 1rem/1.6 var(--font-mono);
}
.dossier-card p,
.timeline-node p {
  color: var(--secondary);
  margin-top: 0.5rem;
  line-height: 1.85;
}
.data-panel {
  background: linear-gradient(105deg, #1f3956, #30547b);
  color: #f2fbff;
}
.data-panel .sheet-wrap,
.data-panel dl {
  display: flex;
  align-items: center;
  gap: 1.55rem;
}
.data-panel .sheet-wrap {
  padding-block: 2.2rem;
}
.data-panel strong {
  font-size: 1.08rem;
}
.data-panel small {
  display: block;
  color: #d0e3f1;
  font-size: 0.78rem;
}
.data-panel dl {
  flex: 1;
  justify-content: space-around;
}
.data-panel dl div {
  display: flex;
  flex-direction: column-reverse;
  gap: 0.45rem;
}
.data-panel dt {
  font: 0.72rem/1.35 var(--font-mono);
  letter-spacing: 0.12em;
  color: #dcf0fb;
}
.data-panel dd {
  font: 550 clamp(1.8rem, 2.6vw, 3rem)/1.1 var(--font-mono);
  margin: 0;
  color: #8af1ff;
}
.timeline {
  list-style: none;
}
.timeline-node {
  margin-inline-start: 0.35rem;
  position: relative;
  padding: 0 0 2rem 1.6rem;
  border-left: 1px solid var(--rule);
}
.timeline-node:last-child {
  padding-bottom: 0;
  border-color: transparent;
}
.timeline-node::before {
  content: '';
  position: absolute;
  top: 0.55rem;
  left: -0.31rem;
  width: 0.55rem;
  height: 0.55rem;
  background: var(--signal);
  transform: rotate(45deg);
}
.timeline-node__date {
  font-size: 0.87rem;
}
.timeline-node h3 {
  font-size: 1.15rem;
}
.timeline-node p {
  font-size: 0.93rem;
}
@media (max-width: 800px) {
  .dossier-section,
  .timeline-section {
    grid-template-columns: 1fr;
  }
  .dossier-section .sheet-link,
  .timeline-section .sheet-link {
    margin-top: 0.55rem;
  }
  .data-panel .sheet-wrap {
    display: block;
    padding-block: 1.5rem;
  }
  .data-panel dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 1.25rem;
  }
  .timeline-node {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    padding-left: 1.2rem;
  }
  .dossier-card p {
    font-size: 0.94rem;
  }
}
</style>
