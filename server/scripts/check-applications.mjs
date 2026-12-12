// 在迁移后的临时 CI 数据库中运行，覆盖真实事务和 MySQL 时间转换。
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createPool, closePool, query } from '../dist/database/pool.js'
import { createEvent, joinEvent, updateEvent } from '../dist/services/eventService.js'
import { submitApplication, getApplications, getApplicationByReceipt, updateApplicationStatus } from '../dist/services/applicationService.js'
import { config } from '../dist/config/index.js'

assert.equal(config.nodeEnv, 'test')
assert.equal(config.database.host, '127.0.0.1')
assert.equal(config.database.name, 'test_db')
assert.equal(process.env.E2E_WRITE_TEST_DB, 'true')

const prefix = randomUUID()
const reviewerId = randomUUID()
const form = { name: '申请回归', email: prefix + '@example.com' }
let eventId
await createPool()
try {
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => submitApplication(form)))
  const saved = results.filter(r => r.status === 'fulfilled')
  const rejected = results.filter(r => r.status === 'rejected')
  console.log('并发成功数', saved.length, '冲突数', rejected.filter(r => r.reason.statusCode === 409).length)
  assert.equal(saved.length, 1)
  assert.ok(rejected.every(r => r.reason.statusCode === 409))
  assert.ok(Math.abs(saved[0].value.created_at.getTime() - Date.now()) < 15000)
  await query('UPDATE applications SET created_at = NOW() - INTERVAL 25 HOUR WHERE email = ?', [form.email])
  const firstReceipt = saved[0].value.receipt
  assert.match(firstReceipt, /^[a-f0-9]{64}$/)
  const [row] = await query('SELECT digest FROM application_receipts WHERE application_id = ?', [saved[0].value.id])
  assert.equal(row.digest, createHash('sha256').update(firstReceipt).digest('hex'))
  const second = await submitApplication(form)
  assert.notEqual(firstReceipt, second.receipt)
  for (let i = 0; i < 20; i++) {
    await submitApplication({ ...form, email: prefix + i + '@example.com' })
  }
  const options = { search: prefix, status: 'pending', limit: 20 }
  const first = await getApplications({ ...options, offset: 0 })
  const last = await getApplications({ ...options, offset: 20 })
  assert.equal(first.pagination.total, 22)
  assert.equal(last.applications.length, 2)
  assert.equal(new Set([...first.applications, ...last.applications].map(a => a.id)).size, 22)
  assert.equal(last.applications[1].id, saved[0].value.id)
  const match = await getApplications({ ...options, search: form.email, offset: 0 })
  assert.equal(match.pagination.total, 2)
  await query('INSERT INTO users (id, username, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    [reviewerId, reviewerId, reviewerId + '@example.com', 'disabled', 'admin'])
  const reviewed = await updateApplicationStatus(saved[0].value.id, 'approved', reviewerId, '审核测试')
  assert.equal(reviewed.status, 'approved')
  assert.equal(reviewed.note, '审核测试')
  assert.equal((await getApplications({ ...options, offset: 0 })).pagination.total, 21)
  assert.equal((await getApplicationByReceipt(firstReceipt)).status, 'approved')
  assert.equal((await getApplicationByReceipt(second.receipt)).status, 'pending')
  assert.equal(await getApplicationByReceipt('a'.repeat(64)), null)
  assert.ok(!('digest' in reviewed) && !('receipt' in reviewed))
  console.log('时间、窗口外重提、翻页、搜索、审核与回执隔离通过')

  const event = await createEvent({
    title: 'QA', creatorId: reviewerId,
    start_time: new Date(Date.now() + 3600000).toISOString(),
    end_time: new Date(Date.now() + 7200000).toISOString()
  })
  eventId = event.id
  const signups = await Promise.all(Array.from({ length: 6 }, () => joinEvent(eventId, reviewerId)))
  for (const response of signups) assert.deepEqual(response.participants, [reviewerId])
  await updateEvent(eventId, { status: 'cancelled' })
  await assert.rejects(joinEvent(eventId, reviewerId), { statusCode: 409 })
  await updateEvent(eventId, {
    status: 'ongoing', start_time: '2020-01-01T00:00:00Z', end_time: '2020-01-01T01:00:00Z'
  })
  await assert.rejects(joinEvent(eventId, reviewerId), { statusCode: 409 })
  console.log('并发报名幂等、取消及过期状态通过')
  await query('DELETE FROM applications WHERE id = ?', [saved[0].value.id])
  assert.equal(await getApplicationByReceipt(firstReceipt), null)
  assert.equal((await query('SELECT 1 FROM application_receipts WHERE application_id = ?', [saved[0].value.id])).length, 0)
} finally {
  if (eventId) await query('DELETE FROM events WHERE id = ?', [eventId])
  await query('DELETE FROM applications WHERE email LIKE ?', [prefix + '%'])
  await query('DELETE FROM users WHERE id = ?', [reviewerId])
  await closePool()
}
