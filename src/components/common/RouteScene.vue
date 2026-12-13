<template>
  <section class="route-scene" :class="`route-scene--${tone}`" :aria-labelledby="headingId">
    <picture class="route-scene__vista" aria-hidden="true">
      <source v-if="mobileImage" media="(max-width: 700px)" :srcset="mobileImage" />
      <img :src="image" alt="" decoding="async" fetchpriority="high" />
    </picture>
    <div class="route-scene__wrap">
      <div class="route-scene__copy">
        <div class="route-scene__mark" aria-hidden="true"><i></i><i></i><i></i></div>
        <p class="route-scene__eyebrow"><span>{{ eyebrow }}</span><span lang="en">{{ code }}</span></p>
        <h1 :id="headingId">{{ title }}</h1>
        <p v-if="summary" class="route-scene__summary">{{ summary }}</p>
        <slot />
      </div>
      <div class="route-scene__frame" aria-hidden="true"></div>
    </div>
    <span class="route-scene__accent" aria-hidden="true"></span>
  </section>
</template>

<script setup>
defineProps({
  headingId: { type: String, required: true },
  title: { type: String, required: true },
  eyebrow: { type: String, required: true },
  code: { type: String, required: true },
  image: { type: String, required: true },
  mobileImage: { type: String, default: '' },
  summary: { type: String, default: '' },
  tone: { type: String, default: 'steel' },
})
</script>

<style scoped>
.route-scene {
  --scene-base: #172f48;
  --scene-ink: #f2f9ff;
  --scene-muted: #d2e6f3;
  --scene-accent: #8ae6f3;
  isolation: isolate;
  position: relative;
  overflow: clip;
  color: var(--scene-ink);
  background: radial-gradient(ellipse at 12% 0%, #ffffff13, transparent 56%), var(--scene-base);
  padding-block-end: 3px;
}
.route-scene__accent {
  position: absolute;
  inset: auto 0 0;
  height: 3px;
  background: var(--scene-accent);
  pointer-events: none;
}
.route-scene--ice { --scene-base: #153b49; --scene-accent: #85e2e7; }
.route-scene--warm { --scene-base: #382b2b; --scene-accent: #ffcc8d; --scene-muted: #f1e4d5; }
.route-scene__vista { position: absolute; inset: 0 0 0 auto; width: 68%; mask-image: linear-gradient(90deg, transparent, #000 23%); }
.route-scene__vista img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 58%; }
.route-scene__vista::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, var(--scene-base) 0%, transparent 48%), linear-gradient(0deg, #07101955, transparent 38%);
}
.route-scene__wrap {
  position: relative;
  width: min(calc(100% - 2 * var(--exp-gutter, 5vw)), var(--exp-width, 80rem));
  min-height: clamp(18rem, 27vw, 25rem);
  margin-inline: auto;
  display: flex;
  align-items: center;
}
.route-scene__copy { position: relative; z-index: 1; max-width: min(44%, 35rem); padding-block: clamp(2rem, 4.5vw, 4rem); }
.route-scene__mark { display: flex; gap: .25rem; margin-block-end: 1rem; }
.route-scene__mark i { display: block; width: .25rem; height: .8rem; background: var(--scene-accent); transform: skewX(-25deg); }
.route-scene__eyebrow {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: .55rem .8rem;
  color: var(--scene-accent);
  margin: 0;
  font-size: .8rem;
  font-weight: 700;
  letter-spacing: .08em;
}
.route-scene__eyebrow span[lang] {
  color: var(--scene-muted);
  border-inline-start: 1px solid #d2e6f366;
  padding-inline-start: .8rem;
  font: 500 .75rem/1.5 var(--font-data, monospace);
  letter-spacing: .12em;
}
.route-scene h1 { color: var(--scene-ink); font-size: clamp(2.3rem, 4.7vw, 4.7rem); line-height: 1.08; letter-spacing: -.04em; margin: .55rem 0 0; }
.route-scene__summary { color: var(--scene-muted); font-size: clamp(.91rem, 1.2vw, 1.08rem); line-height: 1.7; margin: .85rem 0 0; max-width: 33ch; text-wrap: pretty; }
.route-scene__frame { position: absolute; pointer-events: none; inset: 1.2rem 0 1.2rem auto; width: min(42%, 33rem); border-right: 1px solid #d9f5fa70; }
.route-scene__frame::before,.route-scene__frame::after { content: ''; position: absolute; right: 0; width: 1.55rem; border-top: 1px solid #d9f5fa70; }
.route-scene__frame::before { top: 0; }
.route-scene__frame::after { bottom: 0; }
@media (max-width: 700px) {
  .route-scene__vista { inset: 0 0 auto; width: 100%; height: clamp(9.5rem, 43vw, 15rem); mask-image: none; }
  .route-scene__vista::after { background: linear-gradient(0deg, var(--scene-base), transparent 44%); }
  .route-scene__wrap { width: calc(100% - 2rem); min-height: 0; display: block; padding-top: clamp(9rem, 39vw, 14rem); }
  .route-scene__copy { max-width: 100%; padding-block: .3rem 1.5rem; }
  .route-scene__mark { margin-block-end: .6rem; }
  .route-scene__frame { inset: .65rem 0 auto auto; height: 7rem; }
  .route-scene h1 { font-size: clamp(2.05rem, 9vw, 3rem); }
  .route-scene__summary { margin-block-start: .55rem; }
}
</style>
