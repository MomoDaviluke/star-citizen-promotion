export async function up(knex) {
  const [column] = await knex('information_schema.columns')
    .select('CHARACTER_SET_NAME as charset', 'COLLATION_NAME as collation', 'COLUMN_TYPE as type')
    .whereRaw("TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'id'")
  if (column.type !== 'varchar(36)') throw new Error('Unexpected users.id type')
  await knex.schema.createTable('user_sessions', t => {
    t.charset(column.charset)
    t.collate(column.collation)
    t.string('id', 36).primary()
    t.string('user_id', 36).notNullable().references('users.id').onDelete('CASCADE')
    t.string('token_family', 36).notNullable().index()
    t.specificType('refresh_token_hash', 'CHAR(64)').notNullable().unique()
    t.string('user_agent_summary', 120).notNullable()
    t.timestamp('last_active_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('revoked_at').nullable()
    t.timestamp('expires_at').notNullable().index()
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['user_id', 'revoked_at'])
  })
}

export async function down() {
  throw new Error('Forward-only migration. Restore a verified backup instead.')
}
