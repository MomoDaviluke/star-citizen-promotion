// Explicit one-time initialization from the same catalogue used for offline display.
import { readFileSync } from 'node:fs'
import mysql from 'mysql2/promise'
import catalogue, { fleetCategory } from '../../src/data/shipDatabase.js'

const env = process.env
if (!env.DB_HOST || !env.DB_USER || !env.DB_NAME) throw new Error('Specify DB_HOST, DB_USER and DB_NAME')
const db = await mysql.createConnection({
  host: env.DB_HOST, port: Number(env.DB_PORT || 3306), user: env.DB_USER, database: env.DB_NAME,
  password: env.DB_PASSWORD || readFileSync(env.DB_PASSWORD_FILE, 'utf8').trim(),
  serverPublicKey: env.DB_SERVER_PUBLIC_KEY?.replace(/\\n/g, '\n')
})
try {
  await db.beginTransaction()
  const [existing] = await db.query('SELECT id FROM ships LIMIT 1 FOR UPDATE')
  if (existing.length) throw new Error('Refusing to seed a non-empty fleet')
  const rows = Object.entries(catalogue).map(([id, model]) =>
    [id, model.name, model.name, fleetCategory(model), model.image])
  await db.query('INSERT INTO ships (id, name, ship, category, image) VALUES ?', [rows])
  await db.commit()
  process.stdout.write('Seeded ' + rows.length + ' ships\n')
} catch (error) {
  await db.rollback()
  throw error
} finally {
  await db.end()
}
