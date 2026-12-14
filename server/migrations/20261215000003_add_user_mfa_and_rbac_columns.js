export async function up(knex) {
  const [[role]] = await knex.raw("SHOW COLUMNS FROM users LIKE 'role'")
  const expand = role.Type.startsWith('enum(')
    ? ", MODIFY role ENUM('admin','member','guest','super_admin','recruiter','operator') DEFAULT 'member'" : ''
  await knex.raw('ALTER TABLE users ADD mfa_secret_enc TEXT NULL, ADD mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE' + expand)
}

export async function down() {
  throw new Error('Forward-only migration. Restore a verified backup instead.')
}
