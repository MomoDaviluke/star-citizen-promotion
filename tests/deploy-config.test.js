import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const read = path => readFileSync(path, 'utf8').replaceAll('\r', '')
const https = read('nginx.conf.tmpl').split('listen 8443 ssl;')[1]
const compose = read('docker-compose.yml')
const service = name => compose.split('\n  ' + name + ':\n')[1].split(/\n {2}\w+:/)[0]
const monitors = ['MONITOR_WEBHOOK_URL', 'MONITOR_WEBHOOK_FORMAT', 'MONITOR_THRESHOLDS']
const vite = { VITE_SENTRY_DSN: '', VITE_RUM_ENABLED: 'true', VITE_RUM_SAMPLE_RATE: '1' }

test('HTTPS only proxies public health probes', () => {
  expect(https).not.toMatch(/location\s+=\s+\/health\s*\{/)
  expect(https).toContain('location = /health/live')
  expect(https).not.toContain('/health/ready')
})

test('nginx owns security headers and preserves backend response metadata', () => {
  expect(https).toContain('X-Content-Type-Options "nosniff"')
  expect(https).not.toContain('"nosiff"')
  const hidden = [...https.matchAll(/proxy_hide_header (.*?);/g)].map(match => match[1])
  expect([...new Set(hidden)].sort()).toEqual(['Content-Security-Policy', 'Referrer-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'X-XSS-Protection'])
})

test('AI streams use a dedicated unbuffered upstream', () => {
  const ai = https.split('location ^~ /api/ {')[0].split('location ^~ /api/v1/ai/ {')[1]?.split('}')[0]
  for (const directive of [
    'proxy_pass http://backend', 'proxy_http_version 1.1', 'proxy_buffering off', 'gzip off',
    'proxy_read_timeout 180s', 'proxy_send_timeout 180s', 'proxy_set_header Connection ""',
    'proxy_set_header Host $host', 'proxy_set_header X-Real-IP $remote_addr',
    'proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for', 'proxy_set_header X-Forwarded-Proto $scheme'
  ]) expect(ai).toContain(directive + ';')
})

test('frontend uses local fonts', () => {
  expect(read('src/main.js')).not.toContain('fonts.googleapis.com')
})

test('backend receives proxy, session, alert and log settings', () => {
  const backend = service('backend')
  expect(backend).toContain('JWT_ACCESS_EXPIRES_IN=${JWT_ACCESS_EXPIRES_IN:-15m}')
  expect(backend).toContain('TRUSTED_PROXIES=${TRUSTED_PROXIES:-loopback,172.30.0.10}')
  for (const key of monitors) expect(backend).toContain(key + '=${' + key + ':-')
  expect(compose).toContain('subnet: 172.30.0.0/24')
  for (const name of ['nginx', 'backend', 'mysql', 'postgres', 'redis', 'migrate', 'backup']) {
    expect(service(name)).toMatch(/networks:\s+app_net:/)
  }
  expect(service('nginx')).toContain('ipv4_address: 172.30.0.10')
  expect(read('.env.production.example')).toContain('TRUSTED_PROXIES=loopback,172.30.0.10')
  expect(backend).toContain('backend_logs:/app/logs')
  expect(backend).toContain('backend_data:/app/server/data')
  expect(backend).not.toContain('PGVECTOR_URL')
  expect(compose).not.toContain('WS_PORT')
})

test('certbot deploy hook copies renewed certificates with restricted key permissions', () => {
  const reload = read('scripts/reload-nginx-after-cert.sh')
  expect(reload).toContain('shasum -a 256')
  expect(reload).toContain('[ -f ssl/fullchain.pem ] && [ -f ssl/privkey.pem ] || exit 0')
  expect(reload).toContain('nginx -t')
  expect(reload).toContain('nginx -s reload')
  const certbot = service('certbot')
  expect(certbot).toContain('./ssl:/etc/nginx/ssl')
  expect(certbot).toMatch(/certbot renew .*--deploy-hook .*sync-letsencrypt-certs.sh/)
  const hook = read('scripts/sync-letsencrypt-certs.sh')
  for (const token of ['RENEWED_LINEAGE', 'fullchain.pem', 'privkey.pem', 'chmod 640', 'NGINX_GID', 'nginx -s reload']) {
    expect(hook).toContain(token)
  }
})

test('backup image can optionally dump the vector database', () => {
  for (const key of ['PG_HOST=postgres', 'PG_PORT=5432', 'PG_USER=', 'PG_PASSWORD', 'PG_DB=']) {
    expect(service('backend')).toContain(key)
    expect(service('backup')).toContain(key)
  }
  expect(service('backup')).toMatch(/postgres:\s+condition: service_healthy/)
  expect(read('backup/scheduler.sh')).toContain('--run-once')
  expect(read('backup/Dockerfile')).toContain('USER 10001:10001')
  expect(read('Dockerfile.nginx')).toContain('USER 101')
  expect(service('nginx')).toContain('80:8080')
  expect(service('nginx')).toContain('443:8443')
  expect(read('backup/verify-restore.sh')).toContain('manifest.mjs verify')
  expect(service('backup')).toContain('BACKUP_ENCRYPT_KEY_FILE')
  expect(read('backup/Dockerfile')).toContain('postgresql16-client')
  const script = read('backup/backup.sh')
  for (const token of ['--single-transaction', '--routines', '--triggers', 'rclone copy', 'sha256sum', 'pg_dump ', 'mysqldump ']) {
    expect(script).toContain(token)
  }
})

test.each([['Dockerfile', 'backend'], ['Dockerfile.nginx', 'nginx']])('%s forwards public build settings', (file, name) => {
  const stage = read(file).split('RUN npm run build')[0]
  for (const [key, value] of Object.entries(vite)) {
    expect(stage).toContain('ARG ' + key + '="' + value + '"')
    expect(stage).toContain('ENV ' + key + '=${' + key + '}')
    expect(service(name)).toContain(key + ': ${' + key + ':-')
  }
})

test('production template covers Compose credentials, alerts and AI slots', () => {
  const env = read('.env.production.example')
  const slots = [...service('backend').matchAll(/- ((?:LLM_|ANTHROPIC_|EMBEDDING_)\w+)=/g)].map(match => match[1])
  for (const key of ['PG_USER', 'PG_PASSWORD', 'PG_DB', 'TRUSTED_PROXIES', ...monitors, 'LLM_CHAT_API_KEY', ...slots]) {
    expect(env).toContain('\n' + key + '=')
  }
  expect(env).toContain('JWT_ACCESS_EXPIRES_IN=15m')
  expect(env).not.toMatch(/^(WS_PORT|USE_HTTPS|LOG_FILE_ERROR|LOG_FILE_COMBINED)=/m)
})

test('CI checks both Compose profiles with placeholders on Node 22', () => {
  const ci = read('.github/workflows/ci.yml')
  expect(ci).toContain("NODE_VERSION: '22'")
  const notify = ci.split('  notify:')[1]
  expect(notify).toMatch(/needs: .*compose-check/)
  expect(notify).toMatch(/needs\.compose-check\.result .*!= "success"/)
  const job = ci.split('  compose-check:')[1]?.split(/\n {2}[\w-]+:/)[0]
  for (const token of ['JWT_SECRET:', 'DB_PASSWORD:', 'PG_PASSWORD:', 'docker compose config --quiet',
    'docker compose --profile production config --quiet']) expect(job).toContain(token)
})

test('Compose forwards mounted credentials without masking them', () => {
  for (const key of ['SMTP_PASS','MCP_API_KEYS','MFA_ENCRYPTION_KEY','OIDC_CLIENT_SECRET','JWT_SECRET','DB_PASSWORD','PG_PASSWORD']) {
    expect(service('backend')).toContain('- ' + key + '\n')
    expect(service('backend')).toContain('- ' + key + '_FILE\n')
  }
  expect(service('migrate')).toContain('DB_PASSWORD_FILE')
  expect(service('mysql')).toContain('MYSQL_PASSWORD_FILE')
  expect(service('postgres')).toContain('POSTGRES_PASSWORD_FILE')
  const ci = read('.github/workflows/ci.yml')
  expect(ci).not.toContain('snyk/actions/node@master')
  expect(ci).not.toContain('!cancelled()')
})

test.each([[true,true],[false,false],[true,false],[false,true]])('Compose root 直配 %s 应用直配 %s', (root, app) => {
  const env = { ...process.env, COMPOSE_DISABLE_ENV_FILE: '1', DB_ROOT_PASSWORD: root ? 'root-test' : '',
    DB_ROOT_PASSWORD_FILE: root ? '' : '/run/root', DB_PASSWORD: app ? 'app-test' : '',
    DB_PASSWORD_FILE: app ? '' : '/run/app' }
  const { mysql, backup } = JSON.parse(execFileSync('docker', ['compose', '--profile', 'production', 'config', '--format', 'json'], { env, encoding: 'utf8' })).services
  for (const [service, prefix] of [[mysql, 'MYSQL'], [backup, 'DB']]) {
    expect(service.environment[prefix + '_ROOT_PASSWORD'] || '').toBe(env.DB_ROOT_PASSWORD)
    expect(service.environment[prefix + '_ROOT_PASSWORD_FILE'] || '').toBe(env.DB_ROOT_PASSWORD_FILE)
  }
  expect(mysql.environment.MYSQL_PASSWORD).toBe(env.DB_PASSWORD)
  expect(mysql.environment.MYSQL_PASSWORD_FILE).toBe(env.DB_PASSWORD_FILE)
})

test('恢复与调度在读远端前执行保护', () => {
  const restore = read('backup/verify-restore.sh')
  for (const key of ['RESTORE_DRILL_CONFIRM', 'RESTORE_DB_PASSWORD', 'RESTORE_PG_PASSWORD', 'information_schema.tables', 'ALLOW_CUSTOM_DRILL_DB']) expect(restore).toContain(key)
  expect(read('backup/scheduler.sh')).toContain('.last_backup_date')
  expect(read('backup/backup.sh')).toContain('curl --config -')
})

test('Compose runs compiled migrations as nodejs', () => {
  const integration = read('docker-compose.test.yml').split('  migrate:')[1].split('  backend:')[0]
  expect(integration).toContain('target: migrate')
  expect(integration).toContain('command: ["node", "dist/database/migrate.js"]')
  expect(service('migrate')).toContain('target: migrate')
  expect(service('migrate')).toContain('command: ["node", "dist/database/migrate.js"]')
  const stage = read('Dockerfile').split('FROM node:22-alpine AS migrate\n')[1]?.split('FROM ')[0]
  expect(stage).toContain('USER nodejs')
  expect(stage).toContain('CMD ["node", "dist/database/migrate.js"]')
})

test('backup publication precedes atomic metrics and alerts require a target', () => {
  const script = read('backup/backup.sh')
  expect(script.indexOf('backup_last_success_timestamp_seconds')).toBeGreaterThan(script.indexOf('mv "$BACKUP_DIR/.$manifest"'))
  expect(script).toMatch(/mv .* "\$BACKUP_DIR\/backup_metrics.prom"/)
  expect(read('deploy/observability/alerts.yml')).toMatch(/name: backup[\s\S]*BackupStale[\s\S]*up\{job="backup"\}/)
})
