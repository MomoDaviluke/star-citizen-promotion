import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { load, loadAll } from 'js-yaml'
import { expect, test } from 'vitest'
import { THRESHOLDS, passesRelease } from '../load-tests/config/thresholds.mjs'

const read = name => readFileSync('deploy/helm/stellar-nexus/' + name, 'utf8')
test('Helm defaults and production overlays', () => {
  expect(load(read('Chart.yaml'))).toMatchObject({ apiVersion: 'v2', version: '1.0.0', appVersion: '1.9.0' })
  const defaults = load(read('values.yaml'))
  expect(defaults.externalSecret.enabled).toBe(false)
  for (const key of ['migrate', 'hpa', 'pdb', 'networkPolicy']) expect(defaults[key].enabled).toBe(true)
  expect(load(read('values-prod.example.yaml'))).toMatchObject({ ingress: { enabled: true }, externalSecret: { enabled: true } })
  for (const name of ['serviceaccount', 'configmap', 'service-api', 'hpa', 'pdb', 'networkpolicy', 'ingress', 'externalsecret']) {
    expect(read('templates/' + name + '.yaml')).toContain('kind:')
  }
  const pod = read('templates/_helpers.tpl')
  for (const rule of ['runAsNonRoot: true', 'readOnlyRootFilesystem: true', 'allowPrivilegeEscalation: false', '/run/secrets/stellar', '_FILE']) expect(pod).toContain(rule)
  for (const name of ['deployment-api', 'deployment-worker', 'job-migrate']) expect(read('templates/' + name + '.yaml')).toContain('include "stellar.pod"')
})

if (process.env.RENDER_DIR) {
  test('mounted secrets cannot be shadowed by ConfigMap defaults', () => {
    const render = (...args) => spawnSync('helm', ['template', 'stellar', 'deploy/helm/stellar-nexus', ...args], { encoding: 'utf8' })
    for (const [key, flag] of [
      ['REDIS_URL', 'optionalKeys[0]=REDIS_URL'],
      ['REDIS_URL', 'secrets.optionalKeys[0]=REDIS_URL'],
      ['REDIS_URL', 'secrets.requiredKeys[0]=REDIS_URL'],
      ['DB_PASSWORD', 'config.DB_PASSWORD=value']
    ]) {
      const conflict = render('--set', flag)
      expect(conflict.status).toBe(1)
      expect(conflict.stderr).toContain('config.' + key)
    }
    const ok = render('--set', 'optionalKeys[0]=REDIS_URL', '--set-string', 'config.REDIS_URL=')
    expect(ok.status).toBe(0)
    const docs = loadAll(ok.stdout)
    expect(docs.find(d => d.kind === 'ConfigMap').data.REDIS_URL).toBe('')
    for (const deployment of docs.filter(d => d.kind === 'Deployment')) {
      expect(deployment.spec.template.spec.containers[0].env).toContainEqual({
        name: 'REDIS_URL_FILE', value: '/run/secrets/stellar/REDIS_URL'
      })
    }
  })
  for (const profile of ['values', 'values-prod.example']) {
    test('rendered pod contracts ' + profile, () => {
      const docs = loadAll(readFileSync(process.env.RENDER_DIR + '/' + profile + '.yaml', 'utf8'))
      const pods = docs.filter(d => ['Deployment', 'Job'].includes(d.kind)).map(d => d.spec.template.spec)
      expect(pods).toHaveLength(3)
      for (const pod of pods) {
        const [container] = pod.containers
        expect(pod.automountServiceAccountToken).toBe(false)
        expect(pod.securityContext).toMatchObject({ runAsUser: 1001, runAsGroup: 1001, fsGroup: 1001, runAsNonRoot: true })
        expect(container.securityContext).toMatchObject({
          readOnlyRootFilesystem: true, allowPrivilegeEscalation: false, capabilities: { drop: ['ALL'] }
        })
        const env = Object.fromEntries(container.env.map(e => [e.name, e.value]))
        expect(container.volumeMounts).toContainEqual({ name: 'secrets', mountPath: '/run/secrets/stellar', readOnly: true })
        expect(env.DB_PASSWORD_FILE).toBe('/run/secrets/stellar/DB_PASSWORD')
        if (container.name === 'migrate') {
          expect(container.envFrom).toBeUndefined()
          expect(container.command).toEqual(['node', 'dist/database/migrate.js'])
        } else {
          expect(env.RUN_MODE).toBe(container.name)
          for (const key of ['JWT_SECRET', 'PG_PASSWORD', 'MFA_ENCRYPTION_KEY']) {
            expect(env[key + '_FILE']).toBe('/run/secrets/stellar/' + key)
            expect(env[key]).toBeUndefined()
          }
          for (const probe of ['startupProbe', 'readinessProbe', 'livenessProbe']) {
            expect(Boolean(container[probe])).toBe(container.name === 'api')
          }
        }
      }
    })
  }
}

test('release gates both architectures and promotion', () => {
  const source = readFileSync('.github/workflows/release.yml', 'utf8')
  expect(source).toContain('migrate) opts=(--target migrate)')
  const { jobs } = load(source)
  expect(jobs['deploy-production'].needs).toContain('deploy-staging')
  for (const stage of ['staging', 'production']) expect(jobs['deploy-' + stage].environment).toBe(stage)
  for (const term of ['linux/amd64,linux/arm64', 'trivy', 'HIGH,CRITICAL', 'cosign sign', 'cyclonedx', 'sbom', 'kubeconform']) expect(source).toContain(term)
  for (const step of Object.values(jobs).flatMap(job => job.steps)) if (step.uses) expect(step.uses).toMatch(/@[a-f0-9]{40}$/)
})

test('reject SLO boundaries, missing observations and short soak', () => {
  expect(THRESHOLDS.l1.p95Ms).toBe(100)
  expect(THRESHOLDS.write.p95Ms).toBe(250)
  const valid = { readP95: 99, writeP95: 249, serverErrorRate: 0.0009, duration: 1800, rssGrowthPct: 0, heapGrowthPct: 29, eventLoopLagP95: 0.049 }
  expect(passesRelease(valid)).toBe(true)
  for (const change of [{ readP95: 100 }, { writeP95: 250 }, { serverErrorRate: 0.001 }, { duration: 1799 }, { rssGrowthPct: 1 }, { rssGrowthPct: null },
    { heapGrowthPct: 30 }, { heapGrowthPct: null }, { eventLoopLagP95: 0.05 }, { eventLoopLagP95: undefined }]) {
    expect(passesRelease({ ...valid, ...change })).toBe(false)
  }
})
