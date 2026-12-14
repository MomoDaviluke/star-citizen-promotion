export async function up(knex) {
  if (await knex.schema.hasColumn('users', 'token_version')) return
  await knex.schema.alterTable('users', table => {
    table.integer('token_version').unsigned().notNullable().defaultTo(1)
  })
}

export async function down() {
  throw new Error('forward-only: users.token_version is required by active sessions. Apply a new migration instead.')
}
