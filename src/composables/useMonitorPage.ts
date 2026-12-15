import type * as Api from '@/types/api'
type Sample = {
  cpuPercent: number
  heapUsedMb: number
  heapTotalMb: number
  rssPercent: number
  systemMemUsedPercent: number
  eventLoop?: { p95: number }
  dbPool?: { waitingRequests: number }
  redis?: { up: boolean; latencyMs: number }
}
type Rule = { name: string; warn: number | null; critical: number | null }
type Metrics = Omit<Api.MonitorMetrics['data'], 'latest' | 'history' | 'rules'> & {
  latest: Sample | null
  history: Sample[]
  rules: Rule[]
}
type MonitorError = { response?: { data?: { error?: string } } }

import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { monitorService } from '@/services/monitorService'

export function useMonitorPage() {
  const REFRESH_INTERVAL = 5000
  const REPORT_PAGE_SIZE = 20

  const metrics = ref<Metrics | null>(null)
  const alerts = ref<Api.Alerts['data']>([])
  const reports = ref<Api.Reports['data']>([])
  const autoRefresh = ref(true)
  const loading = ref(false)
  const error = ref('')
  const updatedAt = ref<number | null>(null)
  const expandedId = ref('')
  const alertStatus = ref('active')
  const alertSeverity = ref('')
  const reportRequestId = ref('')
  const reportLoading = ref(false)
  const reportSection = ref<{ $el: HTMLElement } | null>(null)
  const reportOpen = ref(false)
  const reportForm = ref<{ category: Api.Report['category']; message: string; requestId: string }>({ category: 'manual', message: '', requestId: '' })

  let timer: ReturnType<typeof setInterval> | null = null

  const latest = computed(() => metrics.value?.latest ?? null)
  const history = computed(() => metrics.value?.history ?? [])
  const rules = computed(() => metrics.value?.rules ?? [])
  const schedulerHealth = computed(() => metrics.value?.scheduler ?? null)
  const requestStats = computed(() => metrics.value?.requests ?? { count: 0, errorRate5xx: 0, p95LatencyMs: 0 })

  const updatedLabel = computed(() => {
    if (!updatedAt.value) return '尚未加载'
    return new Date(updatedAt.value).toLocaleTimeString('zh-CN')
  })

  function buildPath(values: number[], maxValue?: number) {
    if (!values.length) return ''
    const max = maxValue ?? Math.max(...values, 1)
    const range = max || 1
    return values
      .map((v, i) => {
        const x = (i / Math.max(values.length - 1, 1)) * 120
        const y = 32 - Math.min(Math.max(v / range, 0), 1) * 32
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
  }

  function ruleOf(name: string) {
    return rules.value.find(r => r.name === name) ?? { warn: null, critical: null, unit: '' }
  }

  function levelOf(value: number, rule: Pick<Rule, 'warn' | 'critical'>) {
    if (rule.critical !== null && value >= rule.critical) return 'level-critical'
    if (rule.warn !== null && value >= rule.warn) return 'level-warn'
    return 'level-ok'
  }

  const resourceCards = computed(() => {
    const samples = history.value
    const cpuRule = ruleOf('cpu_percent')
    const rssRule = ruleOf('rss_percent')
    const loopRule = ruleOf('event_loop_p95_ms')

    const heapPercent = latest.value && latest.value.heapTotalMb > 0
      ? (latest.value.heapUsedMb / latest.value.heapTotalMb) * 100
      : 0

    return [
      {
        key: 'cpu',
        label: 'CPU 使用率',
        display: `${latest.value?.cpuPercent ?? 0}%`,
        level: levelOf(latest.value?.cpuPercent ?? 0, cpuRule),
        path: buildPath(samples.map(s => s.cpuPercent), 100),
        warn: `${cpuRule.warn}%`,
        critical: `${cpuRule.critical}%`
      },
      {
        // 只作观测：V8 会把堆用到接近上限才 GC，高堆占用是常态，不作为告警依据
        key: 'heap',
        label: '堆内存使用率',
        display: `${heapPercent.toFixed(1)}%`,
        level: 'level-ok',
        path: buildPath(samples.map(s => (s.heapTotalMb > 0 ? (s.heapUsedMb / s.heapTotalMb) * 100 : 0)), 100),
        warn: '仅观测',
        critical: '不告警'
      },
      {
        key: 'rss',
        label: '进程内存占比',
        display: `${latest.value?.rssPercent ?? 0}%`,
        level: levelOf(latest.value?.rssPercent ?? 0, rssRule),
        path: buildPath(samples.map(s => s.rssPercent ?? 0), 100),
        warn: `${rssRule.warn}%`,
        critical: `${rssRule.critical}%`
      },
      {
        key: 'loop',
        label: '事件循环 P95',
        display: `${latest.value?.eventLoop?.p95 ?? 0}ms`,
        level: levelOf(latest.value?.eventLoop?.p95 ?? 0, loopRule),
        path: buildPath(samples.map(s => s.eventLoop?.p95 ?? 0)),
        warn: `${loopRule.warn}ms`,
        critical: `${loopRule.critical}ms`
      },
      {
        key: 'sysmem',
        label: '系统内存',
        display: `${latest.value?.systemMemUsedPercent ?? 0}%`,
        level: 'level-ok',
        path: buildPath(samples.map(s => s.systemMemUsedPercent), 100),
        warn: '—',
        critical: '—'
      }
    ]
  })

  function timeAgo(timestamp: number) {
    if (!timestamp) return '—'
    const diff = Date.now() - timestamp
    if (diff < 60_000) return '刚刚'
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
    return new Date(timestamp).toLocaleString('zh-CN')
  }

  function statusLabel(status: Api.Alert['data']['status']) {
    return { active: '未处理', acked: '已认领', resolved: '已恢复' }[status] ?? status
  }

  function formatSample(sample: Sample) {
    if (!sample) return '（无数据）'
    return [
      `CPU ${sample.cpuPercent}%`,
      `堆 ${sample.heapUsedMb}/${sample.heapTotalMb} MB`,
      `事件循环 P95 ${sample.eventLoop?.p95 ?? 0}ms`,
      `DB 等待 ${sample.dbPool?.waitingRequests ?? "—"}`,
      `Redis ${sample.redis?.up ? `在线 ${sample.redis.latencyMs}ms` : '离线'}`
    ].join('\n')
  }

  async function loadMetrics() {
    // points=60：请求后端对 300 点历史降采样，面板 sparkline 趋势不变、响应更轻
    metrics.value = await monitorService.getMetrics({ points: 60 }) as Metrics
  }

  async function loadAlerts() {
    const params: Record<string, string | number> = { limit: 50 }
    if (alertStatus.value) params.status = alertStatus.value
    if (alertSeverity.value) params.severity = alertSeverity.value
    alerts.value = await monitorService.getAlerts(params)
  }

  async function loadReports() {
    const params: Record<string, string | number> = { limit: REPORT_PAGE_SIZE }
    if (reportRequestId.value) params.requestId = reportRequestId.value
    reports.value = await monitorService.getReports(params)
  }

  async function loadMoreReports() {
    if (reportLoading.value) return
    reportLoading.value = true
    try {
      const params: Record<string, string | number> = { limit: REPORT_PAGE_SIZE, offset: reports.value.length }
      if (reportRequestId.value) params.requestId = reportRequestId.value
      const more = await monitorService.getReports(params)
      if (more.length > 0) {
        reports.value = [...reports.value, ...more]
      }
    } catch {
      // 加载更多失败保持现状，不打断面板
    } finally {
      reportLoading.value = false
    }
  }

  async function refreshAll() {
    loading.value = true
    error.value = ''
    try {
      await Promise.all([loadMetrics(), loadAlerts(), loadReports()])
      updatedAt.value = Date.now()
    } catch (err) {
      error.value = (err as MonitorError).response?.data?.error || '监控数据加载失败，请确认后端服务状态'
    } finally {
      loading.value = false
    }
  }

  async function handleAck(id: string) {
    try {
      await monitorService.ackAlert(id)
      await loadAlerts()
    } catch (err) {
      error.value = (err as MonitorError).response?.data?.error || '认领失败'
    }
  }

  function toggleSnapshot(id: string) {
    expandedId.value = expandedId.value === id ? '' : id
  }

  async function searchByRequest(requestId: string) {
    reportRequestId.value = requestId
    await loadReports()
    await nextTick()
    if (reportSection.value) {
      reportSection.value.$el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  function openReportDialog() {
    reportForm.value = { category: 'manual', message: '', requestId: '' }
    reportOpen.value = true
  }

  async function submitReport() {
    await monitorService.reportIssue({
      category: reportForm.value.category,
      message: reportForm.value.message,
      requestId: reportForm.value.requestId || null
    })
    reportOpen.value = false
    await loadReports()
  }

  function startTimer() {
    stopTimer()
    timer = setInterval(() => {
      refreshAll().catch(() => {})
    }, REFRESH_INTERVAL)
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  watch([autoRefresh, alertStatus, alertSeverity], () => {
    if (autoRefresh.value) {
      startTimer()
    } else {
      stopTimer()
    }
    refreshAll().catch(() => {})
  })

  onMounted(() => {
    refreshAll().catch(() => {})
    if (autoRefresh.value) startTimer()
  })

  onBeforeUnmount(stopTimer)
  return {
    REPORT_PAGE_SIZE, alerts, reports, autoRefresh, loading, error, expandedId, alertStatus,
    alertSeverity, reportRequestId, reportLoading, reportSection, reportOpen, reportForm, latest,
    schedulerHealth, requestStats, updatedLabel, resourceCards, timeAgo, statusLabel, formatSample,
    loadReports, loadMoreReports, refreshAll, handleAck, toggleSnapshot, searchByRequest,
    openReportDialog, submitReport
  }
}
