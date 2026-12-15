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
    if (!key || (env[key] !== undefined && env[key] !== '')) continue
    let value: string
    try {
      value = readFileSync(path, 'utf8').trim()
    } catch {
      throw new Error('无法读取挂载的密钥文件 ' + name)
    }
    if (!value) throw new Error('挂载的密钥文件内容为空 ' + name)
    env[key] = value
  }
}
loadSecretFiles()
