// Coordinates are shared by the static SVG and the animated flight paths.
export const VIEW = [1000, 560]
export const NODE = [625, 271]
export const DURATION = 7.2
export const ROUTES = [
  {
    color: [129, 224, 254],
    inbound: [[52, 426], [246, 410], [382, 137], NODE],
    outbound: [NODE, [737, 341], [810, 428], [974, 388]]
  },
  {
    color: [248, 190, 111],
    inbound: [[982, 62], [866, 59], [820, 245], NODE],
    outbound: [NODE, [545, 297], [426, 405], [211, 474]]
  },
  {
    color: [199, 168, 247],
    inbound: [[963, 505], [827, 513], [747, 353], NODE],
    outbound: [NODE, [503, 230], [454, 113], [492, 38]]
  }
]
export const pathD = p =>
  'M' +
  p[0].join(' ') +
  ' C' +
  p
    .slice(1)
    .map(v => v.join(' '))
    .join(' ')
const clamp = n => Math.max(0, Math.min(1, n))
export function ease(n) {
  n = clamp(n)
  return n * n * (3 - 2 * n)
}
export function bezier(p, q) {
  const u = clamp(q),
    v = 1 - u
  return [0, 1].map(
    k =>
      v * v * v * p[0][k] + 3 * v * v * u * p[1][k] + 3 * v * u * u * p[2][k] + u * u * u * p[3][k]
  )
}
export const cruiseFraction = (i, clock) =>
  ((clock * (0.043 + i * 0.007) + 0.28 * i + 0.06) % 1) * 0.89
export function phaseAt(t) {
  if (t == null) return 'cruise'
  if (t < 2.15) return 'capture'
  if (t < 3.58) return 'approach'
  if (t < 4.65) return 'confluence'
  return 'depart'
}
export function strengthAt(t) {
  if (t == null) return 0
  return ease((t - 2.05) / 1.85) * (1 - ease((t - 4.4) / 2.35))
}
export function flightPoint(i, t, clock, initial) {
  const r = ROUTES[i]
  if (t == null) return bezier(r.inbound, cruiseFraction(i, clock))
  if (t < 3.86) {
    const p = ease((Math.max(t, 0) / 3.86) ** (1.13 + 0.17 * i))
    return bezier(r.inbound, initial[i] + (1 - initial[i]) * p)
  }
  if (t <= 4.35) return NODE
  return bezier(r.outbound, ease((t - 4.35) / (DURATION - 4.35)))
}
export const frameBudget = (width, dpr) =>
  width <= 600
    ? { fps: 24, dpr: Math.min(dpr || 1, 1.25) }
    : { fps: 30, dpr: Math.min(dpr || 1, 1.5) }
