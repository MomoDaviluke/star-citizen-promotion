import { execFileSync } from 'node:child_process'
import { checkSchema } from '../server/src/database/schema.ts'

// Use the same read-only release gate as the API. Never migrate a restored database.
await checkSchema(async sql => {
  const output = execFileSync('mariadb', [...process.argv.slice(2), '-B', '-e', sql], { encoding: 'utf8' })
  const [header, ...rows] = output.trimEnd().split('\n')
  const key = header.split('\t')[0]
  return rows.map(row => ({ [key]: key === 'is_locked' ? Number(row) : row }))
})
process.stdout.write('checkSchema OK\n')
