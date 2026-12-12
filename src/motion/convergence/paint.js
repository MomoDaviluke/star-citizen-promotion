import { ROUTES, NODE, VIEW, flightPoint, strengthAt } from './geometry'

const TAU = Math.PI * 2
const rgba = (c, a) => 'rgba(' + c.join(',') + ',' + Math.max(0, Math.min(1, a)) + ')'
const cool = [154, 228, 251],
  gold = [252, 204, 139],
  violet = [179, 151, 251]
function seed(i) {
  const n = Math.sin(i * 16.193 + 173.1) * 43758.5453
  return n - Math.floor(n)
}
const stars = Array.from({ length: 86 }, (_, i) => ({
  x: 85 + seed(i + 1) * 865,
  y: 15 + seed(i + 92) * 511,
  r: 0.6 + seed(i + 112) * 1.8,
  offset: seed(i + 151) * TAU,
  depth: 0.45 + seed(i + 195) * 0.92
}))
function glow(c, x, y, rx, ry, color, alpha) {
  if (alpha < 0.006) return
  c.save()
  c.translate(x, y)
  c.scale(rx, ry)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, rgba(color, alpha))
  g.addColorStop(0.28, rgba(color, alpha * 0.54))
  g.addColorStop(0.7, rgba(color, alpha * 0.12))
  g.addColorStop(1, rgba(color, 0))
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}
function ellipse(c, x, y, rx, ry, r, paint, width, start = 0, end = TAU) {
  c.strokeStyle = paint
  c.lineWidth = width
  c.beginPath()
  c.ellipse(x, y, rx, ry, r, start, end)
  c.stroke()
}
function curve(c, p, color, width) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(...p[0])
  c.bezierCurveTo(...p[1], ...p[2], ...p[3])
  c.stroke()
}
function ship(c, route, i, clock, t, starts, energy) {
  const p = flightPoint(i, t, clock, starts),
    bound = t == null ? null : Math.max(0, t - 0.02)
  const prev = flightPoint(i, bound, Math.max(0, clock - 0.03), starts)
  const theta = Math.atan2(p[1] - prev[1], p[0] - prev[0])
  const points = []
  // A real path-history tail, rather than a screen-space streak.
  for (let k = 19; k >= 0; k--) {
    const back = (k / 19) * (t == null ? 1.7 : 0.65)
    points.push(
      flightPoint(i, t == null ? null : Math.max(0, t - back), Math.max(0, clock - back), starts)
    )
  }
  c.save()
  c.lineCap = 'round'
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1],
      b = points[k]
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 72) continue
    const v = k / points.length
    c.lineWidth = (1.2 + 3.8 * v) * (1 + energy * 0.38)
    c.strokeStyle = rgba(route.color, v * v * 0.84)
    c.beginPath()
    c.moveTo(...a)
    c.lineTo(...b)
    c.stroke()
  }
  c.translate(...p)
  c.rotate(theta)
  glow(c, -4, 0, 17, 6, route.color, 0.72)
  c.beginPath()
  c.moveTo(9, 0)
  c.lineTo(-5, 3.5)
  c.lineTo(-2, 0)
  c.lineTo(-5, -3.5)
  c.closePath()
  c.fillStyle = 'rgba(242,249,255,.96)'
  c.fill()
  c.restore()
}
export function paintFrame(c, { w, h, clock, eventTime, starts, small }) {
  c.setTransform(w / VIEW[0], 0, 0, h / VIEW[1], 0, 0)
  c.clearRect(0, 0, ...VIEW)
  const e = strengthAt(eventTime),
    [x, y] = NODE
  for (const [i, s] of stars.entries()) {
    if (small && i % 3 === 0) continue
    const dx = Math.sin(clock * 0.105 + s.offset) * 7 * s.depth,
      dy = Math.cos(clock * 0.13 + s.offset) * 5 * s.depth
    c.fillStyle = rgba(
      i % 6 === 0 ? gold : cool,
      0.36 + 0.18 * Math.sin(clock * 0.63 + s.offset) + 0.28 * e
    )
    c.beginPath()
    c.arc(s.x + dx, s.y + dy, s.r * (1 + 0.23 * e), 0, TAU)
    c.fill()
    if (i % 16 === 0) {
      c.strokeStyle = rgba(cool, 0.35)
      c.lineWidth = 0.8
      c.beginPath()
      c.moveTo(s.x + dx - 4, s.y + dy)
      c.lineTo(s.x + dx + 4, s.y + dy)
      c.stroke()
    }
  }
  c.lineCap = 'round'
  for (const route of ROUTES) {
    curve(c, route.inbound, rgba(route.color, 0.29 + 0.4 * e), 1.1 + e)
    curve(c, route.outbound, rgba(route.color, 0.08 + 0.29 * e), 0.95)
  }
  // Two moons move at different depths; the far field is slower than the near traffic.
  const a = clock * 0.16 - 0.3,
    b = clock * 0.105 + 2.5
  for (const { u, r, k, tint } of [
    { u: a, r: 153, k: 0.36, tint: cool },
    { u: b, r: 213, k: 0.23, tint: gold }
  ]) {
    const mx = 540 + Math.cos(u) * r,
      my = 196 + Math.sin(u) * r * k - Math.cos(u) * r * 0.22
    glow(c, mx, my, 10, 10, tint, 0.55)
    c.beginPath()
    c.arc(mx, my, u === a ? 3.2 : 2.2, 0, TAU)
    c.fillStyle = rgba(tint, 0.98)
    c.fill()
  }
  for (let i = 0; i < 3; i++) ship(c, ROUTES[i], i, clock, eventTime, starts, e)
  glow(c, x, y, 27 + e * 165, 15 + e * 102, cool, 0.23 + e * 0.58)
  // The event blooms into a lens, then a single expanding wave. No hard white flash.
  if (e > 0.005) {
    glow(c, x, y, 190 * e, 15 + 14 * e, gold, e * 0.69)
    for (let i = 0; i < 3; i++) {
      const rad = 24 + e * (81 + i * 32)
      ellipse(
        c,
        x,
        y,
        rad,
        rad * (0.46 + i * 0.05),
        -0.32 + i * 0.27,
        rgba(i === 1 ? gold : violet, e * (0.76 - i * 0.13)),
        1.6 + i * 0.3
      )
    }
    for (let i = 0; i < 13; i++) {
      const a = (i * TAU) / 13 + clock * 0.065,
        q = 25 + e * 85 + 16 * Math.sin(a * 3),
        u = x + Math.cos(a) * q,
        v = y + Math.sin(a) * q * 0.57
      c.beginPath()
      c.moveTo(u, v)
      c.lineTo(u + Math.cos(a) * e * 15, v + Math.sin(a) * e * 10)
      c.strokeStyle = rgba(i % 3 === 0 ? gold : cool, e * 0.65)
      c.lineWidth = 1.6
      c.stroke()
    }
  }
  if (eventTime != null && eventTime > 4.12 && eventTime < 6.85) {
    const t = (eventTime - 4.12) / 2.73,
      alpha = Math.sin(Math.PI * t) ** 0.7 * (1 - t * 0.35)
    ellipse(c, x, y, 16 + t * 301, 8 + t * 137, -0.29, rgba(cool, 0.78 * alpha), 2.5 - t)
    ellipse(c, x, y, 15 + t * 283, 7 + t * 127, -0.29, rgba(gold, 0.46 * alpha), 1.25)
  }
  glow(c, x, y, 9 + 16 * e, 8 + 10 * e, [255, 237, 204], 0.72)
}
