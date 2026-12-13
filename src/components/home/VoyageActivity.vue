<template>
  <section
    id="crew-activities"
    class="journal-activity"
    tabindex="-1"
    aria-labelledby="crew-activities-heading"
  >
    <svg
      class="route-chart"
      viewBox="0 0 600 210"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path data-flight-reveal="route" d="M2 206C92 70 265 172 366 83S500 90 607 54" stroke-dasharray="5 6" />
      <path d="M2 212C92 76 269 181 371 88S500 96 607 60" opacity=".35" />
      <circle cx="366" cy="83" r="49" opacity=".32" />
      <circle cx="366" cy="83" r="61" stroke-dasharray="1 5" />
      <circle cx="130" cy="133" r="4" fill="currentColor" />
      <path d="m379 71-15 27-2-12-12-2z" fill="currentColor" />
    </svg>
    <div class="journal-activity__inner">
      <header class="journal-activity__heading">
        <p class="journal-kicker">
          <b aria-hidden="true">01</b>
          新人训练
          <small aria-hidden="true">FLIGHT SCHOOL</small>
        </p>
        <h2 id="crew-activities-heading" data-flight-reveal="journal">一起飞，都做些什么？</h2>
        <RouterLink to="/projects" class="journal-action journal-action--line">
          全部活动
          <span aria-hidden="true">↗</span>
        </RouterLink>
      </header>
      <div class="journal-activity__spread">
        <figure class="journal-plate" data-flight-reveal="plate">
          <picture>
            <source media="(max-width:700px)" srcset="/images/voyage/training-small.webp" />
            <img
              src="/images/voyage/training.webp"
              alt="一架舰船飞越星球明暗交界处，机翼下方是绵延的地表。"
              width="1160"
              height="680"
              loading="lazy"
              decoding="async"
            />
          </picture>
          <figcaption>《星际公民》飞行场景配图，非活动实拍。</figcaption>
        </figure>
        <div class="flight-pass">
          <article v-if="trainingProject" class="journal-activity__copy">
            <p class="journal-activity__type">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                aria-hidden="true"
              >
                <path d="m2 9 10-5 10 5-10 5zm4 2v6l6 3 6-3v-6m4-2v7" />
              </svg>
              {{ trainingProject.type }}
              <span>项目记录 · {{ trainingProject.date }}</span>
            </p>
            <h3 data-flight-reveal="ticket">{{ trainingProject.name }}</h3>
            <p>{{ trainingExcerpt }}</p>
            <RouterLink :to="{ path: '/projects', hash: '#' + trainingProject.slug }" class="journal-action flight-pass__link">
              看第 12 期训练记录
              <span aria-hidden="true">→</span>
            </RouterLink>
          </article>
          <p v-else>本期暂未收录训练项目，可以到活动页查看舰队项目。</p>
          <nav aria-label="舰队行动入口" class="journal-activity__links">
            <RouterLink to="/calendar">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M7 2v6m10-6v6M7 15h3m3 0h3" />
              </svg>
              飞行日历
              <span aria-hidden="true">↗</span>
            </RouterLink>
            <RouterLink to="/members">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2 21a7 7 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 7m1 3a6 6 0 0 1 5 6" />
              </svg>
              机组名册
              <span aria-hidden="true">↗</span>
            </RouterLink>
          </nav>
        </div>
      </div>
    </div>
  </section>
</template>
<script setup>
import { RouterLink } from 'vue-router'
import { trainingProject, trainingExcerpt } from '@/data/projectCatalog'
</script>

<style scoped>
.journal-activity {
  --journal-ink: #102d3c;
  --journal-muted: #415f6e;
  --journal-rule: #92afba;
  --journal-accent: #006579;
  --journal-signal: #914503;
  position: relative;
  overflow: hidden;
  scroll-margin-top: var(--header-h);
  color: var(--journal-ink);
  background: radial-gradient(ellipse at 0 25%, #fbffff 0%, transparent 60%), var(--journal-paper);
}
.route-chart {
  position: absolute;
  pointer-events: none;
  width: min(58%, 48rem);
  top: -1rem;
  right: 4%;
  color: #358091;
  opacity: 0.5;
}
.journal-activity__inner {
  position: relative;
  width: var(--journal-width);
  margin: auto;
  padding-block: clamp(3rem, 5.5vw, 6rem) clamp(4rem, 7vw, 7rem);
}
.journal-activity__heading {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: end;
  margin-bottom: clamp(1.6rem, 2.65vw, 3rem);
}
.journal-activity__heading .journal-kicker {
  grid-column: 1 / -1;
}
h2,
h3 {
  color: inherit;
  margin: 0;
}
h2 {
  font: 680 clamp(2.1rem, 3.65vw, 4.2rem)/1.24 var(--exp-sans);
  letter-spacing: -0.025em;
}
h3 {
  font: 680 clamp(1.8rem, 2.65vw, 2.9rem)/1.3 var(--exp-sans);
  letter-spacing: -0.02em;
}
.journal-activity__spread {
  display: grid;
  grid-template-columns: minmax(0, 1.47fr) minmax(20rem, 1fr);
  background: #fff;
  box-shadow:
    0 1px 2px #22485d26,
    0 16px 42px -12px #21476033;
}
figure {
  margin: 0;
}
picture,
img {
  display: block;
  width: 100%;
  height: 100%;
}
img {
  object-fit: cover;
  object-position: 50% 53%;
  aspect-ratio: 1.72;
}
figcaption {
  position: absolute;
  inset: auto 0 0;
  font-size: 0.69rem;
  color: #e0f1fc;
  padding: 2.7rem 1.1rem 0.8rem;
  background: linear-gradient(transparent, #071726f5);
}
.flight-pass {
  --pad: clamp(1.35rem, 3vw, 3.4rem);
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: linear-gradient(90deg, #007d91 4rem, #ffad49 4rem 5.5rem, transparent 5.5rem) top
    left / 100% 5px no-repeat;
}
.journal-activity__copy,
.flight-pass > p {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  padding: var(--pad);
}
.journal-activity__type {
  display: flex;
  align-items: center;
  gap: 0.48rem;
  width: 100%;
  font-size: 0.83rem;
  font-weight: 600;
  margin: 0 0 clamp(1rem, 1.8vw, 1.7rem);
  color: var(--journal-accent);
}
.journal-activity__type span {
  color: var(--journal-muted);
  margin-left: auto;
  font:
    0.75rem/1.4 var(--journal-mono),
    var(--exp-sans);
}
.journal-activity__copy > p:not(.journal-activity__type) {
  font-size: clamp(0.95rem, 1.17vw, 1.12rem);
  line-height: 1.75;
  color: var(--journal-muted);
  margin: 0.7rem 0 1.5rem;
  text-wrap: balance;
}
.journal-activity__copy .flight-pass__link {
  padding-inline: 1.15rem;
  background: var(--journal-ink);
  color: #fff;
  gap: 1.5rem;
}
.flight-pass__link span {
  color: var(--journal-cyan);
}
.journal-activity__copy .flight-pass__link:hover {
  background: #00596d;
}
.journal-activity__links {
  position: relative;
  display: flex;
  gap: 1.15rem;
  border-top: 1px dashed var(--journal-rule);
  background: #f5fbfc;
  padding: clamp(0.65rem, 1vw, 1.2rem) var(--pad);
}
.journal-activity__links::before,
.journal-activity__links::after {
  content: '';
  position: absolute;
  width: 1.2rem;
  height: 1.2rem;
  top: -0.6rem;
  left: -0.6rem;
  border-radius: 50%;
  background: var(--journal-paper);
  box-shadow: inset 0 1px 3px #22485d26;
}
.journal-activity__links::after {
  left: auto;
  right: -0.6rem;
}
.journal-activity__links a {
  flex: 1;
  color: inherit;
  min-height: 46px;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  text-decoration: none;
  font-size: 0.86rem;
  font-weight: 580;
}
.journal-activity__links a + a {
  border-left: 1px solid #c2d4dc;
  padding-left: 1.15rem;
}
.journal-activity__links svg {
  width: 1.15rem;
  height: 1.15rem;
  stroke: var(--journal-accent);
  fill: none;
  stroke-width: 1.6;
}
.journal-activity__links span {
  margin-left: auto;
  color: var(--journal-muted);
}
.journal-activity__links a:hover {
  color: var(--journal-accent);
  text-shadow: none;
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}
@media (max-width: 1000px) {
  .journal-activity__links {
    gap: 0.75rem;
  }
  .journal-activity__links a + a {
    padding-left: 0.75rem;
  }
}
@media (max-width: 760px) {
  .journal-activity__inner {
    padding-block: 2.1rem 3.1rem;
  }
  .route-chart {
    width: 78%;
    top: 0;
    right: 0;
    opacity: 0.25;
  }
  .journal-activity__heading {
    align-items: center;
    row-gap: 0.75rem;
    margin-bottom: 1.25rem;
  }
  .journal-activity__heading .journal-kicker {
    grid-column: 1;
    margin: 0;
  }
  .journal-activity__heading .journal-action {
    grid-row: 1;
    grid-column: 2;
    font-size: 0.82rem;
    gap: 0.45rem;
  }
  h2 {
    grid-column: 1 / -1;
    font-size: clamp(1.55rem, 7vw, 2.55rem);
  }
  h3 {
    font-size: 1.55rem;
  }
  .journal-activity__spread {
    grid-template-columns: minmax(0, 1fr);
  }
  .flight-pass {
    --pad: clamp(1rem, 5vw, 1.8rem);
  }
  figcaption {
    font-size: 0.65rem;
  }
  .journal-activity__type {
    margin-block: 0.3rem 0.65rem;
  }
  .journal-activity__copy > p:not(.journal-activity__type) {
    margin: 0.4rem 0 0.85rem;
    font-size: 0.93rem;
  }
  .journal-activity__links {
    padding-block: 0.5rem;
  }
}
@media (max-width: 365px) {
  .journal-kicker small {
    display: none;
  }
  .journal-activity__links a {
    gap: 0.3rem;
    font-size: 0.8rem;
  }
}
</style>
