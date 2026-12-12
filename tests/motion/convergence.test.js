import { describe, it, expect } from 'vitest'
import {
  ROUTES,
  NODE,
  DURATION,
  phaseAt,
  flightPoint,
  strengthAt,
  frameBudget
} from '@/motion/convergence/geometry'
describe('轨道交汇的空间和时间', () => {
  it('三条不同航道从不同入口出发，合到同一节点，再走不同出口', () => {
    expect(new Set(ROUTES.map((_, i) => flightPoint(i, 0, 0, [0, 0, 0]).join(','))).size).toBe(3)
    for (let i = 0; i < 3; i++) expect(flightPoint(i, 4.05, 0, [0.1, 0.3, 0.6])).toEqual(NODE)
    expect(
      new Set(ROUTES.map((_, i) => flightPoint(i, DURATION, 0, [0, 0, 0]).join(','))).size
    ).toBe(3)
  })
  it('高潮是一次平滑扩张；起点和结尾不闪屏', () => {
    expect(phaseAt(1)).toBe('capture')
    expect(phaseAt(4.05)).toBe('confluence')
    expect(phaseAt(6)).toBe('depart')
    expect(strengthAt(0)).toBe(0)
    expect(strengthAt(4.05)).toBeGreaterThan(0.95)
    expect(strengthAt(DURATION)).toBe(0)
    for (let t = 0.04; t < DURATION; t += 0.04)
      expect(Math.abs(strengthAt(t) - strengthAt(t - 0.04))).toBeLessThan(0.13)
  })
  it('移动版限制帧率、DPR 和分配像素', () => {
    expect(frameBudget(390, 3).fps).toBeLessThanOrEqual(24)
    expect(frameBudget(390, 3).dpr).toBeLessThanOrEqual(1.3)
    expect(frameBudget(1400, 3).dpr).toBeLessThanOrEqual(1.5)
  })
})
