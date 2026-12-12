// A migration and its API must resolve the same database, including local development.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'

if (process.env.NODE_ENV !== 'test' && process.env.DISPOSABLE_MYSQL !== 'yes') {
  const file = process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development'
  dotenv.config({ path: fileURLToPath(new URL('../../' + file, import.meta.url)) })
}
