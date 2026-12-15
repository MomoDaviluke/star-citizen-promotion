<template>
  <section v-if="ship" id="featured-vessel" class="vessel-gallery" tabindex="-1" aria-labelledby="vessel-name">
    <div class="deck-joint" aria-hidden="true"></div>
    <div class="vessel-gallery__inner">
      <header class="vessel-heading">
        <p class="journal-kicker">
          <b aria-hidden="true">02</b>
          舰船图鉴
          <small aria-hidden="true">SHIP ARCHIVE</small>
        </p>
        <RouterLink to="/fleet" class="journal-action journal-action--line">
          完整舰库
          <span aria-hidden="true">↗</span>
        </RouterLink>
      </header>
      <div class="vessel-exhibit">
        <div class="vessel-identity">
          <p class="maker">
            <span>本期选读</span>
            {{ ship.manufacturer }}
          </p>
          <h2 id="vessel-name" data-flight-reveal="vessel">{{ ship.name }}</h2>
        </div>
        <figure>
          <div class="hull-frame">
            <div class="journal-plate" data-flight-reveal="hull">
              <img
                v-if="ship.image"
                :src="ship.image"
                :srcset="ship.image === catalogue['400i'].image ? `/images/ships/400i-480.webp 480w, /images/ships/400i-960.webp 960w, ${ship.image} 1820w` : undefined"
                sizes="(max-width: 700px) calc(100vw - 36px), (max-width: 1150px) 62vw, 760px"
                :alt="ship.name"
                width="1820"
                height="1024"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
          <figcaption>
            <span>舰船档案图 / {{ ship.name }}</span>
            <i aria-hidden="true"></i>
            <span>第四舰队舰库</span>
          </figcaption>
        </figure>
        <div class="exhibit-note">
          <h3>{{ slug === '400i' ? '为深空探索而造。' : ship.category }}</h3>
          <p class="vessel-role">{{ ship.role }}</p>
          <dl class="specimen-data" data-flight-reveal="specs">
            <div v-for="field in fields" :key="field.label">
              <dt>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  aria-hidden="true"
                >
                  <path :d="icons[field.label.split(' · ')[1]]" />
                </svg>
                {{ field.label.split(' · ')[0] }}
              </dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
          <RouterLink :to="'/fleet/' + slug" class="journal-action journal-action--solid">
            打开 {{ ship.name.split(' ').at(-1) }} 舰船档案
            <span aria-hidden="true">→</span>
          </RouterLink>
          <p class="spec-source">参数取自本站舰船档案。</p>
        </div>
      </div>
      <nav class="related-vessels" aria-label="其他展舰">
        <span>另见舰档</span>
        <RouterLink v-for="v in related" :key="v.slug" :to="'/fleet/' + v.slug">
          {{ v.name }}
          <i aria-hidden="true">↗</i>
        </RouterLink>
      </nav>
    </div>
  </section>
</template>

<script setup>
import { RouterLink } from 'vue-router'
import { computed } from 'vue'
import { usePublicFleet } from '@/composables/usePublicFleet'
import catalogue, { recommendedShips } from '@/data/shipDatabase'

const ships = usePublicFleet()
const ship = computed(() => ships.value.find(item => item.slug === '400i') ?? ships.value[0])
const slug = computed(() => ship.value?.slug)
const icons = {
  LENGTH: 'M3 5v14M21 5v14M6 12h12M9 9l-3 3 3 3m6 0 3-3-3-3',
  CREW: 'M3 21v-2a6 6 0 0 1 12 0v2M6 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0m10-3a3 3 0 0 1 0 6m1 4q4 1 4 7',
  CARGO: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5'
}
const fields = computed(() => Object.keys(icons)
  .map(key => ship.value?.details.find(field => field.label.endsWith(key)))
  .filter(Boolean))
const related = computed(() => ships.value
  .filter(item => item.slug !== slug.value)
  .sort((a, b) => Number(recommendedShips.includes(b.slug)) - Number(recommendedShips.includes(a.slug)))
  .slice(0, 2))
</script>

<style scoped>
.vessel-gallery {
  --journal-ink: #f2f8ff;
  --journal-muted: #d4e3f2;
  --journal-rule: #83a8c5a1;
  --journal-accent: #93f5ff;
  --journal-signal: #ffcc83;
  position: relative;
  scroll-margin-top: var(--header-h);
  color: var(--journal-ink);
  background:
    linear-gradient(90deg, #bad6ff0d 1px, transparent 1px) center / 3.5rem 3.5rem,
    linear-gradient(#bad6ff0d 1px, transparent 1px) center / 3.5rem 3.5rem,
    radial-gradient(ellipse at 88% 26%, #496fa7, transparent 65%),
    linear-gradient(118deg, #203c5d, transparent 67%),
    var(--journal-steel);
}
/* A machined panel join between the bright flight log and the ship plate. */
.deck-joint {
  height: clamp(1.05rem, 2.15vw, 2rem);
  background: var(--journal-paper);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 32% 100%, calc(32% - 2rem) 12%, 0 12%);
  margin-top: -1px;
}
.deck-joint::after {
  content: '';
  display: block;
  width: 2.1rem;
  height: 100%;
  margin-left: calc(32% + 0.45rem);
  background: repeating-linear-gradient(90deg, #287687 0 4px, transparent 4px 10px);
  transform: skewX(43deg);
}
@media (min-width: 761px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  body:not(.reduce-motion) .deck-joint::after {
    transform-origin: left;
    transform: skewX(43deg) scaleX(calc(.3 + .7 * var(--deck-seam, 1)));
    opacity: calc(.35 + .65 * var(--deck-seam, 1));
  }
}
.vessel-gallery__inner {
  width: var(--journal-width);
  margin: auto;
  padding-block: clamp(2.7rem, 4.3vw, 4.8rem) clamp(2rem, 3.25vw, 4rem);
}
.vessel-heading,
.related-vessels,
.related-vessels a,
figcaption,
.maker,
.specimen-data dt {
  display: flex;
  align-items: center;
}
.vessel-heading {
  justify-content: space-between;
  margin-bottom: clamp(1.6rem, 2.5vw, 2.6rem);
}
.vessel-heading .journal-kicker {
  margin: 0;
}
.vessel-exhibit {
  display: grid;
  grid-template-columns: minmax(18rem, 0.84fr) minmax(0, 1.5fr);
  grid-template-areas: 'identity image' 'notes image';
  column-gap: clamp(2rem, 5vw, 5rem);
  align-items: center;
}
.vessel-identity {
  grid-area: identity;
  align-self: end;
}
.maker,
.vessel-role,
.spec-source,
.related-vessels > span,
.specimen-data dt {
  color: var(--journal-muted);
}
.maker {
  gap: 0.65rem;
  font-size: 0.77rem;
  line-height: 1.5;
  letter-spacing: 0.035em;
  margin: 0;
}
.maker span {
  font-size: 0.69rem;
  font-weight: 620;
  letter-spacing: 0.08em;
  padding: 0.16rem 0.48rem;
  background: var(--journal-signal);
  color: #25344e;
  flex: none;
}
h2 {
  color: inherit;
  font: 680 clamp(2.95rem, 5.2vw, 5.6rem)/1.14 var(--exp-sans);
  letter-spacing: -0.045em;
  margin: 0.5rem 0 0;
}
figure {
  grid-area: image;
  min-width: 0;
  margin: 0;
}
.hull-frame {
  position: relative;
  padding: 0.54rem;
  border: 1px solid #accbe5b0;
  background: #b7d6ff14;
  box-shadow: 0 19px 36px -20px #102342c7;
}
.hull-frame::before,
.hull-frame::after {
  content: '';
  position: absolute;
  width: 3rem;
  height: 3rem;
  color: var(--journal-accent);
}
.hull-frame::before {
  inset: -1px auto auto -1px;
  border-top: 2px solid;
  border-left: 2px solid;
}
.hull-frame::after {
  inset: auto -1px -1px auto;
  border-bottom: 2px solid;
  border-right: 2px solid;
}
figure img {
  width: 100%;
  height: auto;
  display: block;
  aspect-ratio: 1820/1024;
  object-fit: contain;
}
figcaption {
  gap: 0.8rem;
  margin-top: 0.85rem;
  font-size: 0.72rem;
  color: var(--journal-muted);
  letter-spacing: 0.04em;
}
figcaption i {
  flex: 1;
  height: 0.5rem;
  background: repeating-linear-gradient(90deg, var(--journal-rule) 0 1px, transparent 1px 0.55rem);
}
.exhibit-note {
  grid-area: notes;
  align-self: start;
}
h3 {
  color: inherit;
  font: 560 clamp(1.18rem, 1.55vw, 1.55rem)/1.4 var(--exp-sans);
  letter-spacing: 0.01em;
  margin: 1rem 0 0.38rem;
}
.vessel-role {
  font-size: 0.89rem;
  line-height: 1.75;
  margin: 0;
}
.specimen-data {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-block: 1px solid var(--journal-rule);
  padding-block: 0.9rem;
  margin: 1.4rem 0 1.5rem;
}
.specimen-data div + div {
  padding-left: 1rem;
  border-left: 1px solid var(--journal-rule);
}
.specimen-data dt,
.related-vessels > span {
  gap: 0.5rem;
  font-size: 0.78rem;
}
.specimen-data svg {
  width: 1.1rem;
  height: 1.1rem;
  color: var(--journal-accent);
}
.specimen-data dd {
  margin: 0.4rem 0 0;
  color: var(--journal-ink);
  font: 600 clamp(1.1rem, 1.45vw, 1.45rem)/1.25 var(--journal-mono);
  white-space: nowrap;
}
.spec-source {
  font-size: 0.72rem;
  margin: 0.6rem 0 0;
}
.related-vessels {
  flex-wrap: wrap;
  gap: 0 1.75rem;
  border-top: 1px solid var(--journal-rule);
  margin-top: clamp(1.8rem, 3.3vw, 3.6rem);
  padding-top: 0.7rem;
}
.related-vessels a {
  color: inherit;
  min-height: 46px;
  gap: 0.55rem;
  font-size: 0.87rem;
  text-decoration: none;
}
.related-vessels i {
  color: var(--journal-accent);
  font-style: normal;
}
.related-vessels a:hover {
  color: var(--journal-accent);
  text-decoration: underline;
  text-underline-offset: 0.25rem;
  text-shadow: none;
}
@media (max-width: 1000px) {
  .vessel-exhibit {
    column-gap: 1.5rem;
  }
  .specimen-data div + div {
    padding-left: 0.7rem;
  }
}
@media (max-width: 760px) {
  .vessel-gallery__inner {
    padding-block: 1.3rem 1.4rem;
  }
  .vessel-heading {
    margin-bottom: 1.25rem;
  }
  .vessel-heading .journal-action {
    gap: 0.45rem;
    font-size: 0.82rem;
  }
  .vessel-exhibit {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'identity' 'image' 'notes';
    gap: 1.1rem;
  }
  h2 {
    font-size: clamp(2.5rem, 10.5vw, 3.8rem);
  }
  h3 {
    margin-top: 0;
    font-size: 1.35rem;
  }
  .specimen-data {
    margin-block: 1rem;
  }
  .hull-frame {
    padding: 0.33rem;
  }
  figcaption {
    font-size: 0.67rem;
  }
  .related-vessels {
    gap: 0 1rem;
    margin-top: 1.35rem;
  }
  .related-vessels > span {
    width: 100%;
  }
  .related-vessels a {
    font-size: 0.81rem;
  }
}
@media (max-width: 365px) {
  .journal-kicker small {
    display: none;
  }
  .specimen-data dd {
    font-size: 1rem;
  }
}
</style>
