import { readFileSync } from 'node:fs'
import { passesRelease } from './config/thresholds.mjs'
import { evaluateThreshold } from './lib/report.mjs'

const image = process.argv[2]
if (!/^ghcr\.io\/.+@sha256:[a-f0-9]{64}$/.test(image)) throw Error('Expected signed API digest')
const read = path => JSON.parse(readFileSync(new URL('./reports/' + path + '.json', import.meta.url), 'utf8'))
const reads = ['stats', 'fleet', 'members', 'pilots', 'projects', 'events', 'settings']
  .flatMap(name => [1, 10, 50, 100].map(n => read(`l1/L1-${name}-${n}c`)))
const writes = [1, 5].map(n => read(`l1/L1-profile-put-${n}c`))
const mixed = read('l2/80-20-mixed')
const soak = read('l3/soak')
for (const [key, results] of Object.entries({ l1: reads, write: writes, l2: [mixed], l3: [soak] })) {
  for (const result of results) {
    if (!evaluateThreshold(result, key).pass) throw Error('Failed scenario: ' + result.title)
  }
}
const report = {
  image,
  readP95: Math.max(...reads.map(r => r.latency.p95)),
  writeP95: Math.max(...writes.map(r => r.latency.p95)),
  serverErrorRate: Math.max(...[...reads, ...writes, mixed, soak].map(r => r.serverErrorRate)),
  duration: soak.duration,
  rssGrowthPct: soak.rssGrowthPct,
  heapGrowthPct: soak.heapGrowthPct,
  eventLoopLagP95: soak.eventLoopLagP95
}
if (!passesRelease(report)) throw Error('Release SLO failed')
console.log(JSON.stringify(report))
