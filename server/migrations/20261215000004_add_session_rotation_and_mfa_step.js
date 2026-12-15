export async function up(knex) {
  await knex.schema.alterTable('user_sessions', t => t.string('replaced_by', 36).nullable())
  await knex.schema.alterTable('users', t => t.bigInteger('mfa_last_used_step').nullable())
}

export async function down() {
  throw new Error('Forward-only migration. Restore a verified backup instead.')
}
