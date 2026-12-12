import { DURATION, cruiseFraction, frameBudget, phaseAt, strengthAt } from './geometry'
import { paintFrame } from './paint'

// Single capped animation loop. Its clock only advances with visible, unpaused frames.
export function createConvergenceEngine({ stage, canvas, cloud, world, onState }) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  let ctx = null
  try {
    if (typeof CanvasRenderingContext2D !== 'undefined')
      ctx = canvas.getContext('2d', { alpha: true })
  } catch {
    /* Static SVG fallback on restricted browsers. */
  }
  let id = 0,
    last = null,
    clock = 0,
    eventTime = null,
    starts = [0, 0, 0],
    phase = 'cruise',
    paused = false
  let inView = false,
    disposed = false,
    size = { fps: 24, dpr: 1 },
    w = 1,
    h = 1,
    previousState = ''
  const isStatic = () =>
    !!media.matches ||
    !ctx ||
    !!/** @type {Navigator & {connection?: {saveData?: boolean}}} */ (navigator).connection
      ?.saveData
  const enabled = () => !disposed && !paused && !isStatic() && inView && !document.hidden
  function report() {
    const state = { phase, paused, still: isStatic(), active: eventTime !== null }
    const serialized = JSON.stringify(state)
    if (serialized !== previousState) {
      previousState = serialized
      onState(state)
    }
  }
  function paint() {
    if (!ctx || isStatic()) return
    const energy = strengthAt(eventTime)
    const dx = Math.sin(clock * 0.15) * 3,
      dy = Math.sin(clock * 0.23) * 2.8
    cloud.style.transform =
      'translate(' +
      dx.toFixed(2) +
      'px,' +
      dy.toFixed(2) +
      'px) scale(' +
      (1 + Math.sin(clock * 0.1) * 0.025 + 0.31 * energy).toFixed(4) +
      ')'
    cloud.style.opacity = (0.46 + 0.52 * energy).toFixed(3)
    world.style.transform =
      'translate(' +
      dx.toFixed(2) +
      'px,' +
      (dy - 7 * energy).toFixed(2) +
      'px) rotate(' +
      (-1.4 + Math.sin(clock * 0.11) * 1.6).toFixed(2) +
      'deg) scale(' +
      (1 + 0.12 * energy).toFixed(3) +
      ')'
    paintFrame(ctx, { w, h, clock, eventTime, starts, small: stage.clientWidth < 600 })
  }
  function tick(now) {
    id = 0
    if (!enabled()) return
    if (last === null) {
      last = now
      paint()
    } else if (now - last >= 1000 / size.fps - 1) {
      const d = Math.min((now - last) / 1000, 0.09)
      last = now
      clock += d
      if (eventTime !== null) {
        eventTime += d
        if (eventTime >= DURATION) {
          eventTime = null
          phase = 'complete'
        } else phase = phaseAt(eventTime)
      }
      paint()
      report()
    }
    id = requestAnimationFrame(tick)
  }
  function suspend() {
    if (id) cancelAnimationFrame(id)
    id = 0
    last = null
  }
  function sync() {
    if (!enabled()) suspend()
    else if (!id) {
      last = null
      id = requestAnimationFrame(tick)
    }
    report()
  }
  function resize() {
    size = frameBudget(stage.clientWidth, window.devicePixelRatio)
    w = Math.max(1, Math.round(stage.clientWidth * size.dpr))
    h = Math.max(1, Math.round(stage.clientHeight * size.dpr))
    if (!isStatic()) {
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      if (inView && !document.hidden) paint()
    }
  }
  function preference() {
    if (isStatic()) {
      suspend()
      eventTime = null
      phase = 'cruise'
      paused = false
      cloud.style.removeProperty('opacity')
      cloud.style.removeProperty('transform')
      world.style.removeProperty('transform')
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
    } else resize()
    sync()
  }
  const io =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(entries => {
          inView = !!entries[entries.length - 1]?.isIntersecting
          sync()
        })
      : null
  if (io) io.observe(stage)
  else inView = true
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
  ro?.observe(stage)
  if (!ro) window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', sync)
  media.addEventListener?.('change', preference)
  resize()
  sync()
  return {
    start() {
      if (isStatic() || disposed) return
      paused = false
      starts = [0, 1, 2].map(i => cruiseFraction(i, clock))
      eventTime = 0
      phase = 'capture'
      sync()
    },
    togglePause() {
      if (isStatic() || disposed) return
      paused = !paused
      sync()
    },
    dispose() {
      disposed = true
      suspend()
      io?.disconnect()
      ro?.disconnect()
      media.removeEventListener?.('change', preference)
      document.removeEventListener('visibilitychange', sync)
      if (!ro) window.removeEventListener('resize', resize)
    }
  }
}
