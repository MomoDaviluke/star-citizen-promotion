export async function up(knex) {
  if (await knex.schema.hasColumn('users', 'token_version')) return
  await knex.schema.alterTable('users', table => {
    table.integer('token_version').unsigned().notNullable().defaultTo(1)
  })
}

export async function down(knex) {
  if (await knex.schema.hasColumn('users', 'token_version')) {
    await knex.schema.alterTable('users', table => table.dropColumn('token_version'))
  }
}
