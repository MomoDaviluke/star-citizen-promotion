<template>
  <section class="worlds-section" aria-labelledby="worlds-title">
    <div class="worlds-inner">
      <div class="worlds-copy">
        <p class="chapter">
          附录
          <i></i>
          星图笔记
        </p>
        <h2 id="worlds-title">
          火星，
          <br />
          红色的邻居。
        </h2>
        <p class="worlds-deck">从轨道俯望，暗色平原和明亮的高地在这颗赤红星球的表面交错。</p>
        <details>
          <summary>展开舰队档案</summary>
          <p class="worlds-note">以下是本站的虚构任务参数，并非真实天文测量。</p>
          <dl>
            <div v-for="row in planetData.rows" :key="row.key">
              <dt>{{ row.key }}</dt>
              <dd>{{ row.value }}</dd>
            </div>
          </dl>
        </details>
      </div>
      <figure data-flight-reveal="image">
        <img
          src="/images/sc/expedition-mars.webp"
          alt="以真实火星纹理绘制的星球半明半暗，可见表面暗色地貌。"
          width="720"
          height="720"
          loading="lazy"
          decoding="async"
        />
        <figcaption>
          <b lang="en">{{ planetData.name }}</b>
          <span>纹理：NASA / JPL-Caltech</span>
        </figcaption>
      </figure>
    </div>
  </section>
</template>
<script setup>
defineProps({ planetData: { type: Object, required: true } })
</script>
<style scoped>
.worlds-section {
  --journal-accent: #853818;
  color: #382b2b;
  background: linear-gradient(106deg, #fff6ed, transparent 75%), #efdece;
  border-left: 4px solid #bb6743;
}
.worlds-inner {
  padding-inline: clamp(1.45rem, 4vw, 4rem);
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  gap: 2rem;
  align-items: center;
}
.worlds-copy {
  padding-block: clamp(2.8rem, 5vw, 5rem);
}
.chapter {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin: 0 0 1.1rem;
  font-size: 0.8rem;
  letter-spacing: 0.09em;
  color: #823916;
}
.chapter i {
  width: 1.7rem;
  height: 1px;
  background: currentColor;
}
h2 {
  margin: 0;
  font: 660 clamp(2.1rem, 4.2vw, 4.5rem)/1.15 var(--exp-sans);
  letter-spacing: -0.04em;
  color: inherit;
}
.worlds-deck {
  max-width: 24rem;
  margin: 1.15rem 0;
  color: #664c41;
  line-height: 1.85;
}
details {
  max-width: 25rem;
}
summary {
  width: fit-content;
  min-height: 44px;
  padding-block: 0.6rem;
  color: #853818;
  cursor: pointer;
  font-size: 0.9rem;
}
.worlds-note {
  color: #664c41;
  font-size: 0.85rem;
  line-height: 1.6;
}
dl {
  margin: 0.8rem 0 0;
}
dl > div {
  display: flex;
  gap: 0.5rem;
  justify-content: space-between;
  border-top: 1px solid #c9b2a2;
  padding-block: 0.35rem;
}
dt {
  color: #674b40;
  font-size: 0.8rem;
}
dd {
  margin: 0;
  font-size: 0.85rem;
}
figure {
  min-width: 0;
  margin: 0;
  display: grid;
  justify-items: center;
  align-content: center;
  padding-block: 1.65rem;
}
figure img {
  display: block;
  width: min(80%, 26rem);
  aspect-ratio: 1;
  height: auto;
  border-radius: 50%;
  box-shadow:
    0 0 0 1px #ab735660,
    0 0 0 0.55rem #f3decf,
    0 0 0 calc(0.55rem + 1px) #ab735660;
}
figcaption {
  display: flex;
  align-items: baseline;
  gap: 0.65rem;
  color: #674b40;
  font-size: 0.72rem;
  margin-top: 1.4rem;
}
figcaption b {
  color: #853818;
  letter-spacing: 0.12em;
}
@media (max-width: 660px) {
  .worlds-inner {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
  .worlds-copy {
    padding-block: 2rem 0;
  }
  figure {
    padding-block: 1rem 1.75rem;
  }
  figure img {
    width: min(74%, 17rem);
  }
}
</style>
