/**
 * @file 各层性能阈值
 * @description 压测结果判定标准，可按需调整
 * @module load-tests/config/thresholds
 */

export const THRESHOLDS = {
  /** L1 公开读端点（缓存命中）*/
  l1: {
    p95Ms: 100,
    errorRate: 0.01,
    minQps: 50
  },
  write: { p95Ms: 250 },
  serverErrorRate: 0.001,
  /** L1 认证端点（bcrypt 12 轮）*/
  l1Auth: {
    p95Ms: 500,
    errorRate: 0.05
  },
  /** L2 混合负载 */
  l2: {
    p95Ms: 300,
    cacheHitRate: 0.7
  },
  /** L3 稳定性长跑 */
  l3: {
    duration: 1800,
    rssGrowthPct: 0,
    heapGrowthPct: 30,
    eventLoopLagP95Ms: 50,
    errorRate: 0.001
  },
  /** L5 前端性能（桌面标准，参考 DBG-03）*/
  l5: {
    lcp: 2500,
    cls: 0.1,
    inp: 200,
    fps: 50
  }
}

export function heapGrowth(start, end) {
  return Number.isFinite(start) && start > 0 && Number.isFinite(end) && end >= 0
    ? ((end - start) / start) * 100 : null
}

export function passesRelease({ readP95, writeP95, serverErrorRate, duration, rssGrowthPct, heapGrowthPct, eventLoopLagP95 }) {
  return [readP95, writeP95, serverErrorRate, duration, rssGrowthPct, heapGrowthPct, eventLoopLagP95].every(Number.isFinite) &&
    readP95 >= 0 && readP95 < THRESHOLDS.l1.p95Ms &&
    writeP95 >= 0 && writeP95 < THRESHOLDS.write.p95Ms &&
    serverErrorRate >= 0 && serverErrorRate < THRESHOLDS.serverErrorRate &&
    duration >= THRESHOLDS.l3.duration && rssGrowthPct >= -100 && rssGrowthPct <= THRESHOLDS.l3.rssGrowthPct &&
    heapGrowthPct >= -100 && heapGrowthPct < THRESHOLDS.l3.heapGrowthPct &&
    eventLoopLagP95 >= 0 && eventLoopLagP95 * 1000 < THRESHOLDS.l3.eventLoopLagP95Ms
}
