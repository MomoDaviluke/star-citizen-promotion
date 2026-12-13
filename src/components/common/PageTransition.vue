<template>
  <div ref="frame" class="flight-page" :data-flight-route="path"
    :data-flight-surface="transition.surface" :data-flight-direction="transition.direction">
    <slot />
  </div>
  <div v-if="sweep" :key="sweep.seq" class="flight-sweep" aria-hidden="true"
    :data-direction="sweep.direction" :data-tone="sweep.tone"
    :data-seq="sweep.seq" @animationend="finishSweep" @animationcancel="finishSweep">
    <span class="flight-sweep__veil"></span>
    <span class="flight-sweep__beam"></span>
    <span v-if="sweep.direction !== 'calm'" class="flight-sweep__tag">
      <b>{{ sweep.index }}</b><i>//</i><span>{{ sweep.code }}</span><em>{{ sweep.direction === 'backward' ? '↖' : sweep.direction === 'depth' ? '↘' : '↗' }}</em>
    </span>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { installFlightArrival } from '@/motion/flightArrival'
import { resolveRouteTransition } from '@/motion/routeTransition'

const props = defineProps({ path: { type: String, required: true } })
const transition = ref(resolveRouteTransition(null, props.path))
const frame = ref(null)
const sweep = ref(null)
const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
const reduced = () => preference?.matches || document.body.classList.contains('reduce-motion')
let release, timer, classes
let seq = 0

function clearSweep() {
  clearTimeout(timer)
  sweep.value = null
}
function finishSweep(event) {
  if (event.target !== event.currentTarget && !event.target.matches('.flight-sweep__beam')) return
  if (sweep.value?.seq === Number(event.currentTarget.dataset.seq)) clearSweep()
}
function sync() {
  if (reduced()) clearSweep()
}
function attach() {
  release?.()
  const { direction, surface } = transition.value
  release = installFlightArrival(frame.value, surface, { direction })
}
onMounted(() => {
  attach()
  preference?.addEventListener?.('change', sync)
  if (typeof MutationObserver === 'function') {
    classes = new MutationObserver(sync)
    classes.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  }
})
watch(() => props.path, (next, prev) => {
  clearSweep()
  transition.value = resolveRouteTransition(prev, next)
  attach()
  if (reduced() || transition.value.direction === 'none') return
  const id = ++seq
  sweep.value = { ...transition.value, seq: id }
  timer = setTimeout(() => {
    if (sweep.value?.seq === id) clearSweep()
  }, 460)
}, { flush: 'post' })
onBeforeUnmount(() => {
  release?.()
  clearSweep()
  classes?.disconnect()
  preference?.removeEventListener?.('change', sync)
})
</script>
