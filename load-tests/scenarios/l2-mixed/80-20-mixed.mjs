/**
 * @file L2 读写混合负载
 * @description 8 个虚拟用户跑 GET（80%），2 个跑 PUT（20%）
 *              验证缓存失效、写竞争、连接池混合负载
 * @module load-tests/scenarios/l2-mixed/80-20-mixed
 */

import { parseArgs, probe, buildUrl, runScenario } from '../../lib/client.mjs'
import { saveResult, appendSummary, evaluateThreshold } from '../../lib/report.mjs'
import { authHeaders } from '../../lib/auth.mjs'
import { TARGETS } from '../../config/targets.mjs'

async function main() {
  const args = parseArgs()
  const connections = args.smoke ? 2 : 10
  const duration = args.smoke ? 5 : 60

  console.log(`🚀 L2 读写混合负载 ${args.smoke ? '[SMOKE]' : '[FULL]'}`)
  console.log(`   总并发 ${connections} | 读:写 = 8:2 | 持续 ${duration}s`)

  if (!await probe(TARGETS.backend)) {
    console.error('❌ 后端不可达')
    process.exit(1)
  }

  const memberHeaders = await authHeaders('member')

  // 读请求配置（80% 流量）
  const readUrls = [
    buildUrl('backend', '/api/stats'),
    buildUrl('backend', '/api/fleet'),
    buildUrl('backend', '/api/members')
  ]

  // 用 autocannon 多请求模式：通过 requests 数组混合读和写
  const readRequests = readUrls.map(url => ({
    method: 'GET',
    path: new URL(url).pathname,
    // 每个读请求占 8/30 权重（3 个读端点 × 8 = 24，加上 6 个写 = 30，比例 8:2）
  }))

  const writeRequests = Array(6).fill(null).map(() => ({
    method: 'PUT',
    path: '/api/auth/profile',
    headers: memberHeaders,
    body: JSON.stringify({ username: 'loadtest_member' })
  }))

  const allRequests = [...Array(8).fill(readRequests).flat(), ...writeRequests]

  const formatted = await runScenario({
    title: 'L2-80-20-mixed',
    url: TARGETS.backend,
    connections,
    duration,
    requests: allRequests,
    expectRateLimit: true
  })

  saveResult('l2', '80-20-mixed', formatted)
  const evaluation = evaluateThreshold(formatted, 'l2')
  if (!evaluation.pass) process.exitCode = 1
  appendSummary('L2', '80-20-mixed', formatted, evaluation)

  console.log(`\nP50=${formatted.latency.p50}ms P95=${formatted.latency.p95}ms QPS=${formatted.requests.qps} 429=${formatted.rateLimited} 错误率=${(formatted.errorRate * 100).toFixed(2)}% ${evaluation.pass ? '✅' : '❌'}`)
  console.log('✅ L2 混合负载完成')
}

main().catch(err => {
  console.error('L2 失败:', err)
  process.exit(1)
})
