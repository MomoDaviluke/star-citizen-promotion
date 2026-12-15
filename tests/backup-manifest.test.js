import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, appendFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, expect } from 'vitest'

test('签名绑定批次和摘要，损坏批次不计入保底，保留无关文件', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'dr-test-'))
  const run = (...args) => execFileSync(process.execPath, [resolve('backup/manifest.mjs'), ...args], {
    cwd, env: { ...process.env, BACKUP_ENCRYPT_KEY: 'test-only' }, stdio: 'pipe'
  })
  const ids = ['20000101_000000','20000102_000000','20000103_000000','20000104_000000','20000105_000000']
  try {
    writeFileSync(join(cwd, 'mysql.counts'), 'users\t2\n')
    for (const stamp of ids) {
      const name = 'backup_' + stamp + '.sql.gz.enc'
      writeFileSync(join(cwd, name), 'archive')
      writeFileSync(join(cwd, name + '.sha256'), createHash('sha256').update('archive').digest('hex') + '  ' + name + '\n')
      run('create', stamp)
    }
    const latest = join(cwd, 'manifest_' + ids[4] + '.json')
    const original = readFileSync(latest)
    appendFileSync(latest, ' ')
    expect(() => run('verify', ids[4])).toThrow(/HMAC/)
    writeFileSync(latest, original)
    appendFileSync(join(cwd, 'backup_' + ids[4] + '.sql.gz.enc'), 'broken')
    expect(() => run('verify', ids[4])).toThrow(/archive/)
    writeFileSync(join(cwd, 'backup_unrelated.sql.gz'), 'keep')
    run('rotate', cwd, '1', '3')
    expect(existsSync(join(cwd, 'manifest_' + ids[0] + '.json'))).toBe(false)
    expect(existsSync(join(cwd, 'manifest_' + ids[1] + '.json'))).toBe(true)
    expect(existsSync(join(cwd, 'backup_unrelated.sql.gz'))).toBe(true)
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})
