import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const [action, arg, parameter, minimum] = process.argv.slice(2)
const key = process.env.BACKUP_ENCRYPT_KEY
const engines = ['mysql', 'postgres']
const name = id => 'manifest_' + id + '.json'
const signature = id => 'manifest_' + id + '.hmac'
const archive = (id, index) => (index ? 'backup_pg_' : 'backup_') + id + '.sql.gz' + (key ? '.enc' : '')
const read = file => readFileSync(file, 'utf8')
const sign = data => {
  const authKey = createHmac('sha256', key).update('stellar-dr/manifest/v1').digest()
  return createHmac('sha256', authKey).update(data).digest('hex')
}

function createdAt(id) {
  if (!/^\d{8}_\d{6}$/.test(id)) throw Error('invalid batch')
  return new Date(Date.UTC(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8),
    +id.slice(9, 11), +id.slice(11, 13), +id.slice(13))).toISOString()
}

function counts(engine) {
  return Object.fromEntries(read(engine + '.counts').trim().split('\n').filter(Boolean).map(line => {
    const match = /^(.+)[\t|](\d+)$/.exec(line)
    if (!match) throw Error('invalid row count')
    return [match[1], Number(match[2])]
  }))
}

function create(id) {
  const databases = engines.slice(0, existsSync('postgres.counts') ? 2 : 1).map((engine, i) => {
    const file = archive(id, i)
    return { engine, file, sha256: read(file + '.sha256').slice(0, 64), size: statSync(file).size, rowCounts: counts(engine) }
  })
  const data = JSON.stringify({ batchId: id, createdAt: createdAt(id), encrypted: !!key, databases })
  if (key) writeFileSync(signature(id), sign(data))
  writeFileSync(name(id), data)
}

function manifest(dir, id) {
  const data = readFileSync(join(dir, name(id)))
  if (key) {
    const mac = readFileSync(join(dir, signature(id)))
    if (mac.length !== 64 || !timingSafeEqual(mac, Buffer.from(sign(data)))) throw Error('HMAC mismatch')
  }
  const batch = JSON.parse(data)
  if (batch.batchId !== id || batch.createdAt !== createdAt(id) || batch.encrypted !== !!key ||
      !Array.isArray(batch.databases) || ![1, 2].includes(batch.databases.length)) throw Error('invalid manifest')
  for (const [i, db] of batch.databases.entries()) {
    if (db.engine !== engines[i] || db.file !== archive(id, i) || !/^[a-f0-9]{64}$/.test(db.sha256) ||
        !Number.isSafeInteger(db.size) || db.size < 1 || !db.rowCounts) throw Error('invalid archive metadata')
  }
  return batch
}

async function verify(dir, batch) {
  for (const { file, size, sha256 } of batch.databases) {
    const path = join(dir, file)
    if (statSync(path).size !== size || read(path + '.sha256') !== sha256 + '  ' + file + '\n') throw Error('invalid archive ' + file)
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    if (hash.digest('hex') !== sha256) throw Error('archive SHA-256 mismatch ' + file)
  }
}

const rclone = (...args) => execFileSync('rclone', args, { encoding: 'utf8' })
async function rotate(store, days) {
  const remote = store === 'remote'
  const uri = process.env.DR_REMOTE
  const list = remote ? rclone('lsf', uri, '--files-only').split('\n') : readdirSync(store)
  const ids = list.filter(f => /^manifest_\d{8}_\d{6}\.json$/.test(f)).sort().reverse()
  if (ids.length <= Number(minimum)) return
  let good = 0
  for (const item of ids) {
    const id = item.slice(9, -5)
    const expired = Date.parse(createdAt(id)) < Date.now() - days * 86400000
    if (!expired && good >= Number(minimum)) continue
    const dir = remote ? mkdtempSync(join(tmpdir(), 'rotate-')) : store
    const fetch = files => {
      if (remote) rclone('copy', uri, dir, ...files.flatMap(f => ['--include', '/' + f]))
    }
    const metadata = key ? [item, signature(id)] : [item]
    let files
    try {
      fetch(metadata)
      const batch = manifest(dir, id)
      files = batch.databases.flatMap(db => [db.file, db.file + '.sha256'])
      if (good < Number(minimum)) {
        fetch(files)
        await verify(dir, batch)
        good++
        continue
      }
    } catch {
      process.stderr.write('Skipping unverifiable batch ' + id + '\n')
      continue
    } finally {
      if (remote) rmSync(dir, { recursive: true })
    }
    for (const file of [...metadata, ...files]) {
      if (remote) rclone('deletefile', uri + '/' + file)
      else unlinkSync(join(store, file))
    }
  }
}

if (action === 'create') create(arg)
else if (action === 'rotate') {
  if (![parameter, minimum].every(n => /^[1-9]\d*$/.test(n))) throw Error('invalid retention')
  await rotate(arg, Number(parameter))
} else {
  const batch = manifest('.', arg)
  if (action === 'files') {
    if (process.env.RESTORE_PG_HOST && batch.databases.length !== 2) throw Error('missing PostgreSQL archive')
    for (const db of batch.databases) process.stdout.write(db.file + '\n')
  } else if (action === 'verify') await verify('.', batch)
  else if (action === 'report') {
    const databases = batch.databases.slice(0, process.env.RESTORE_PG_HOST ? 2 : 1).map(db => db.engine)
    const rowChecks = Object.fromEntries(databases.map(engine => [engine, counts(engine)]))
    for (const db of batch.databases.slice(0, databases.length)) {
      if (JSON.stringify(rowChecks[db.engine]) !== JSON.stringify(db.rowCounts)) throw Error('row count mismatch ' + db.engine)
    }
    process.stdout.write(JSON.stringify({ status: 'ok', batchId: arg, databases, migrations: rowChecks.mysql.knex_migrations,
      rowChecks, archiveAgeSeconds: Number(parameter) - Date.parse(batch.createdAt) / 1000,
      restoreDurationSeconds: Math.floor(Date.now() / 1000) - Number(parameter) }) + '\n')
  } else throw Error('invalid action')
}
