import { readFileSync } from 'node:fs'
// A migration and its API must resolve the same database, including local development.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'

if (process.env.NODE_ENV !== 'test' && process.env.DISPOSABLE_MYSQL !== 'yes') {
  const file = process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development'
  dotenv.config({ path: fileURLToPath(new URL('../../' + file, import.meta.url)) })
}

export function loadSecretFiles(env: NodeJS.ProcessEnv = process.env) {
  for (const [name, path] of Object.entries(env)) {
    if (!name.endsWith('_FILE') || !path) continue
    const key = name.slice(0, -5)
    if (!key || env[key] !== undefined) continue
    try {
      env[key] = readFileSync(path, 'utf8').trim()
    } catch {
      throw new Error('无法读取挂载的密钥文件 ' + name)
    }
  }
}
loadSecretFiles()
