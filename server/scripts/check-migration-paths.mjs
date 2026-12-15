/**
 * Integration rehearsal on a throwaway local MySQL 8 instance. Never loads an .env,
 * drops databases, modifies a pre-existing schema, or connects to a remote host.
 * Provision three brand new databases as described in RELEASE.md.
 */
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import knex from 'knex'
import configs from '../knexfile.js'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const connection = configs.test.connection
assert.equal(process.env.NODE_ENV, 'test')
assert.equal(process.env.DISPOSABLE_MYSQL, 'yes')
assert.equal(connection.host, '127.0.0.1')
assert.ok(Number.isInteger(connection.port) && connection.port > 1024 && (connection.port !== 3306 || process.env.GITHUB_ACTIONS === 'true'))
assert.equal(connection.database, 'stellar_check_empty')
const names = ['stellar_check_empty', 'stellar_check_history', 'stellar_check_untracked']

function run(database, message, status = 0) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/database/migrate.ts'], {
    encoding: 'utf8',
    env: { ...process.env, DB_NAME: database, NODE_ENV: 'production' }
  })
  assert.equal(result.status, status, result.stderr)
  assert.match(result.stdout + result.stderr, message)
}

for (const database of names) {
  const db = knex({ ...configs.test, connection: { ...connection, database } })
  try {
    assert.equal((await db.raw('SHOW TABLES'))[0].length, 0, 'Must use newly provisioned empty schemas')
    if (database === names[2]) {
      await db.schema.createTable('applications', t => t.string('id').primary())
      await db('applications').insert({ id: 'preserve' })
      run(database, /missing Knex ledger/, 1)
      assert.equal((await db.raw('SHOW TABLES'))[0].length, 1)
      assert.deepEqual(await db('applications').pluck('id'), ['preserve'])
    } else {
      if (database === names[1]) {
        for (let index = 0; index < 12; index++) await db.migrate.up()
        for (const role of ['admin', 'member', 'guest']) {
          await db('users').insert({ id: role, username: role, email: role + '@example.invalid', password_hash: 'fixture', role })
        }
        assert.equal(await db.schema.hasColumn('applications', 'note'), false)
        await db('applications').insert({ id: 'before', name: 'fixture', email: 'qa@example.invalid' })
      }
      run(database, /Migration check passed/)
      run(database, /0 applied/)
      assert.equal((await db('knex_migrations')).length, 19)
      assert.equal(await db.schema.hasColumn('applications', 'note'), true)
      assert.equal(await db.schema.hasColumn('users', 'token_version'), true)
      for (const [table, columns] of Object.entries({
        users: ['mfa_last_used_step', 'mfa_enabled', 'mfa_secret_enc'],
        user_sessions: ['replaced_by', 'refresh_token_hash', 'token_family', 'revoked_at'],
        password_reset_tokens: ['token_hash', 'used_at']
      })) for (const column of columns) assert.ok(await db.schema.hasColumn(table, column))
      assert.equal(await db.schema.hasTable('application_receipts'), true)
      assert.equal((await db('application_receipts')).length, 0)
      assert.equal((await db('members')).length, 0)
      if (database === names[1]) {
        assert.deepEqual((await db('users').pluck('role')).sort(), ['admin', 'guest', 'member'])
        assert.deepEqual(await db('applications').pluck('id'), ['before'])
        await db('applications').where('id', 'before').update({ note: 'after' })
        assert.deepEqual(await db('applications').pluck('note'), ['after'])
      }
    }
    console.info('PASS', database)
  } finally {
    await db.destroy()
  }
}
