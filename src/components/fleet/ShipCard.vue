<template>
  <RouterLink
    class="ship-card"
    :to="{ name: '舰船详情', params: { slug: ship.slug } }"
    :aria-label="`查看 ${ship.name} 的舰船详情`"
  >
    <div class="ship-card__image">
      <img v-if="ship.image && !imageFailed" :src="ship.image" :alt="ship.name" width="400" height="225"
        loading="lazy" decoding="async" @error="imageFailed = true" />
      <span v-else class="ship-card__placeholder">暂无舰船影像</span>
    </div>
    <div class="ship-card__content">
      <p class="ship-card__meta">{{ ship.manufacturer }} <span>／</span> {{ ship.category }}</p>
      <h3 class="ship-card__name">{{ ship.name }}</h3>
      <p class="ship-card__role">{{ ship.role }}</p>
      <dl v-if="summary.length" class="ship-card__specs">
        <div v-for="spec in summary" :key="spec.label">
          <dt>{{ spec.label }}</dt><dd>{{ spec.value }}%</dd>
        </div>
      </dl>
      <span class="ship-card__more">查看舰船 <span aria-hidden="true">↗</span></span>
    </div>
  </RouterLink>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({ ship: { type: Object, required: true } })
const imageFailed = ref(false)
const summary = computed(() => props.ship.specs?.slice(0, 3) ?? [])
watch(() => props.ship.image, () => { imageFailed.value = false })
</script>

<style scoped>
.ship-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--exp-line);
  border-radius: .9rem;
  background: var(--exp-surface);
  color: var(--exp-ink);
  text-decoration: none;
}
.ship-card:hover { border-color: var(--exp-accent); }
.ship-card:focus-visible { outline: 2px solid var(--exp-accent); outline-offset: 3px; }
.ship-card__image {
  aspect-ratio: 16 / 9;
  display: grid;
  place-items: center;
  background: var(--exp-paper);
  border-block-end: 1px solid var(--exp-line);
}
.ship-card__image img { display: block; width: 100%; height: 100%; object-fit: cover; }
.ship-card__placeholder { color: var(--exp-muted); font-size: .875rem; }
.ship-card__content { display: flex; flex-direction: column; gap: .7rem; flex: 1; padding: 1.1rem 1.2rem; }
.ship-card__meta { color: var(--exp-muted); font-size: .8125rem; }
.ship-card__meta span { padding-inline: .2rem; }
.ship-card__name {
  color: var(--exp-ink);
  font-family: inherit;
  font-size: clamp(1.3rem, 2.1vw, 1.85rem);
  line-height: 1.15;
  overflow-wrap: anywhere;
}
.ship-card__role { color: var(--exp-muted); line-height: 1.55; }
.ship-card__specs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(3.1rem, 1fr));
  gap: .65rem;
  padding-top: .7rem;
  margin: .15rem 0 0;
  border-top: 1px solid var(--exp-line);
}
.ship-card__specs dt { color: var(--exp-muted); font-size: .78rem; }
.ship-card__specs dd { margin: .14rem 0 0; font-variant-numeric: tabular-nums; }
.ship-card__more { display: flex; justify-content: space-between; color: var(--exp-accent); font-weight: 650; margin-top: auto; padding-top: .35rem; }

@media (prefers-reduced-motion: no-preference) {
  .ship-card__more span { transition: transform 220ms ease-out; }
  .ship-card:focus-visible .ship-card__more span { transform: translate(.22rem, -.15rem); }
}
@media (prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine) {
  .ship-card__image { overflow: hidden; }
  .ship-card__image img { transition: transform 460ms cubic-bezier(.18, .68, .32, 1); }
  .ship-card:hover .ship-card__image img { transform: scale(1.055); }
  .ship-card:hover .ship-card__more span { transform: translate(.22rem, -.15rem); }
}
</style>
