<template>
  <div ref="frame" class="flight-page" :data-flight-route="path" :data-flight-surface="surface">
    <!-- Keep route content in normal flow. Only individual landmarks animate. -->
    <slot />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { flightSurface, installFlightArrival } from '@/motion/flightArrival'

const props = defineProps({ path: { type: String, required: true } })
const surface = computed(() => flightSurface(props.path))
const frame = ref(null)
let release
function attach() {
  release?.()
  release = installFlightArrival(frame.value, surface.value)
}
onMounted(attach)
watch(() => props.path, attach, { flush: 'post' })
onBeforeUnmount(() => release?.())
</script>
