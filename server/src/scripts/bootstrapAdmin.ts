import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import bcrypt from 'bcryptjs'
import { body } from 'express-validator'
import type { RowDataPacket } from 'mysql2/promise'
import { config } from '../config/index.js'
import { closePool, createPool, transaction } from '../database/pool.js'

import { createWsEventBus } from '../services/wsEventBus.js'

type Options = { mode: 'promote'; email: string }
  | { mode: 'create'; email: string; username: string; password: string }

class BootstrapError extends Error {}

export async function bootstrapAdmin(options: Options, deps = { transaction }): Promise<void> {
  const input = { email: options.email.trim() }
  const validation = await body('email').isEmail().bail().normalizeEmail().run({ body: input })
  if (!validation.isEmpty() || input.email.length > 100) throw new BootstrapError('邮箱无效')
  if (options.mode === 'create') {
    if (!/^[a-zA-Z0-9_一-龥]{3,20}$/.test(options.username)) throw new BootstrapError('用户名无效')
    const password = options.password
    if ([...password].length < 12 || Buffer.byteLength(password) > 72 ||
        !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      throw new BootstrapError('密码至少 12 字符，包含大小写字母和数字，最多 72 字节')
    }
  }

  let promotedId: string | undefined
  await deps.transaction(async conn => {
    if (options.mode === 'promote') {
      const [users] = await conn.execute<RowDataPacket[]>('SELECT id, role FROM users WHERE email = ? FOR UPDATE', [input.email])
      if (!users.length) throw new BootstrapError('用户不存在')
      if (users[0].role !== 'admin') {
        promotedId = users[0].id
        await conn.execute("UPDATE users SET role = 'admin', token_version = token_version + 1 WHERE id = ?", [users[0].id])
      }
      return
    }
    const [admins] = await conn.execute<RowDataPacket[]>("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    if (admins.length) throw new BootstrapError('已有管理员，拒绝创建')
    const hash = await bcrypt.hash(options.password, config.bcrypt.saltRounds)
    await conn.execute(
      "INSERT INTO users (id, username, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')",
      [randomUUID(), options.username, input.email, hash]
    )
  }, 'bootstrap-admin')
  if (promotedId) {
    const bus = createWsEventBus()
    try {
      await bus.publishRevoke(promotedId)
    } finally {
      await bus.close()
    }
  }
}

async function main(args: string[]) {
  let options: Options
  if (args.length === 2 && args[0] === '--promote') {
    options = { mode: 'promote', email: args[1] }
  } else if (args.length === 1 && args[0] === '--create') {
    options = {
      mode: 'create', email: process.env.ADMIN_EMAIL || '', username: process.env.ADMIN_USERNAME || '',
      password: process.env.ADMIN_PASSWORD || ''
    }
  } else {
    throw new BootstrapError('用法 admin:bootstrap -- --promote <email> 或 --create')
  }
  await createPool()
  try {
    await bootstrapAdmin(options)
    process.stdout.write('管理员已就绪，请重新登录\n')
  } finally {
    await closePool()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    const message = error instanceof BootstrapError ? error.message : '管理员引导失败，请检查数据库、迁移和账号唯一性'
    process.stderr.write(message + '\n')
    process.exitCode = 1
  })
}
