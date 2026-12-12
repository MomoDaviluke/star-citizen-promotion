<template>
  <div ref="stage" class="convergence-field" aria-hidden="true" :class="{ 'is-live': !still }">
    <div class="field-depth"></div>
    <div ref="cloud" class="field-nebula"></div>
    <img
      ref="world"
      class="field-world"
      src="/images/dockyard/projection-world.webp"
      alt=""
      width="640"
      height="640"
      decoding="async"
    />
    <svg class="field-map" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
      <g v-for="route in ROUTES" :key="route.color.join()">
        <path :d="pathD(route.inbound)" :stroke="'rgb(' + route.color.join(',') + ')'" />
        <path
          :d="pathD(route.outbound)"
          :stroke="'rgb(' + route.color.join(',') + ')'"
          opacity=".4"
        />
      </g>
      <circle :cx="NODE[0]" :cy="NODE[1]" r="5" fill="#fff0cd" />
    </svg>
    <canvas ref="canvas" class="field-traffic"></canvas>
  </div>
  <aside
    class="convergence-control"
    aria-label="星轨交汇互动投影"
    :data-phase="phase"
    :data-still="still"
    :data-paused="paused"
  >
    <div class="signal-name">
      <span aria-hidden="true"></span>
      星轨交汇
      <small lang="en">CONVERGENCE</small>
    </div>
    <p class="signal-status" role="status" aria-live="polite" aria-atomic="true">{{ status }}</p>
    <div v-if="!still" class="signal-actions">
      <button class="activate" type="button" :aria-disabled="active && !paused" @click="activate">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m2 4 8 6 8-6M2 16l8-6 8 6" />
          <circle cx="10" cy="10" r="2" />
        </svg>
        {{ active && !paused ? '交汇进行中' : '启动交汇' }}
      </button>
      <button
        class="pause-space"
        type="button"
        :aria-label="paused ? '恢复星轨动效' : '暂停星轨动效'"
        :aria-pressed="paused"
        @click="engine?.togglePause()"
      >
        <span aria-hidden="true">{{ paused ? '▷' : 'Ⅱ' }}</span>
        {{ paused ? '恢复' : '暂停' }}
      </button>
    </div>
  </aside>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { NODE, ROUTES, pathD } from '@/motion/convergence/geometry'
import { createConvergenceEngine } from '@/motion/convergence/engine'

const stage = ref(null),
  canvas = ref(null),
  cloud = ref(null),
  world = ref(null)
const phase = ref('cruise'),
  paused = ref(false),
  still = ref(true),
  active = ref(false)
const messages = {
  cruise: '三条航道正在巡航',
  capture: '航道捕获 · 三舰向节点靠拢',
  approach: '三舰加速 · 正在合流',
  confluence: '星门共振 · 轨道交汇',
  depart: '引力波扩散 · 编队离场',
  complete: '交汇完成 · 已恢复巡航'
}
const status = computed(() =>
  still.value
    ? '静态观测 · 三条航道汇入同一节点'
    : paused.value
      ? '投影已暂停'
      : messages[phase.value]
)
let engine
function activate() {
  if (!active.value || paused.value) engine?.start()
}
onMounted(() => {
  engine = createConvergenceEngine({
    stage: stage.value,
    canvas: canvas.value,
    world: world.value,
    cloud: cloud.value,
    onState(s) {
      phase.value = s.phase
      paused.value = s.paused
      still.value = s.still
      active.value = s.active
    }
  })
})
onBeforeUnmount(() => engine?.dispose())
</script>

<style scoped>
.convergence-field {
  pointer-events: none;
  position: absolute;
  z-index: 0;
  width: min(68%, 83rem);
  aspect-ratio: 1000/560;
  right: 0.6%;
  top: 1.5%;
  isolation: isolate;
}
.field-depth,
.field-nebula,
.field-map,
.field-traffic {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.field-depth {
  background: radial-gradient(
    ellipse at 62% 45%,
    rgb(8 15 35 / 0.7),
    rgb(15 19 41 / 0.41) 32%,
    transparent 65%
  );
}
.field-nebula {
  background: url('/images/dockyard/projection-nebula.webp') center/cover no-repeat;
  mix-blend-mode: screen;
  opacity: 0.5;
  mask-image: radial-gradient(ellipse 64% 58% at 57% 47%, black 38%, transparent 91%);
  transform-origin: 62.5% 48.4%;
}
.field-world {
  position: absolute;
  width: 36%;
  height: auto;
  left: 36%;
  top: 3.5%;
  opacity: 0.96;
  pointer-events: none;
}
.field-map {
  fill: none;
  stroke-width: 1.8;
  opacity: 0.62;
}
.field-traffic {
  display: none;
}
.is-live .field-traffic {
  display: block;
}
.is-live .field-map {
  display: none;
}
.convergence-control {
  position: absolute;
  z-index: 2;
  right: var(--exp-gutter);
  bottom: clamp(4rem, 6.8vw, 7rem);
  min-width: 14.3rem;
  padding: 0.8rem 1rem 0.65rem;
  color: #f3f8fa;
  background: linear-gradient(110deg, #09141eea, #111c24cf);
  border-left: 2px solid #b4dfeb;
  border-radius: 0 4px 4px 0;
}
.signal-name {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  font: 650 1rem/1.2 var(--exp-sans);
}
.signal-name > span {
  display: none;
}
.signal-name small {
  font-size: 0.58rem;
  letter-spacing: 0.13em;
  color: #b3d2d9;
}
.signal-status {
  margin: 0.4rem 0 0.2rem;
  font-size: 0.78rem;
  line-height: 1.4;
  color: #c6d5da;
  min-height: 1.1rem;
}
.signal-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.signal-actions button {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.42rem;
  cursor: pointer;
  min-height: 44px;
  min-width: 44px;
  line-height: 1.1;
  font-size: 0.86rem;
  font-weight: 650;
  border-radius: 2px;
}
.activate {
  padding: 0.45rem 0.8rem;
  background: #ccf0f2;
  color: #0c2933;
  border: 0;
}
.activate[aria-disabled='true'] {
  background: #9dbbc1;
  color: #1d343d;
  cursor: default;
}
.activate svg {
  width: 19px;
  height: 19px;
  stroke: currentColor;
  stroke-width: 1.4;
  fill: none;
}
.pause-space {
  padding: 0.4rem 0.45rem;
  color: #e0edf1;
  border: 1px solid #668087;
  background: #142730;
}
.pause-space > span {
  font: 700 0.95rem/1 var(--exp-sans);
}
.signal-actions button:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}
@media (max-width: 760px) {
  .convergence-field {
    width: 108%;
    max-width: 43rem;
    right: -3%;
    top: 1.2%;
  }
  .convergence-control {
    bottom: auto;
    top: clamp(10.5rem, 29vw, 16rem);
    right: var(--exp-gutter);
    min-width: 0;
    padding: 0.45rem 0.6rem 0.4rem;
  }
  .signal-name {
    font-size: 0.86rem;
  }
  .signal-name small {
    font-size: 0.49rem;
  }
  .signal-status {
    margin: 0.2rem 0;
    font-size: 0.72rem;
  }
  .signal-actions {
    gap: 0.3rem;
  }
  .signal-actions button {
    font-size: 0.76rem;
    min-height: 44px;
  }
  .activate {
    padding: 0.25rem 0.52rem;
  }
  .field-nebula {
    background-image: url('/images/dockyard/projection-nebula-mobile.webp');
  }
}
@media (max-height: 540px) and (min-width: 641px) {
  .convergence-control {
    bottom: 2.5rem;
  }
  .convergence-field {
    max-width: 47rem;
  }
}
</style>
