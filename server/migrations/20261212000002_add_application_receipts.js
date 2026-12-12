// No backfill: historic email addresses are not proof of ownership.
// Keep private verifier material out of existing SELECT a.* admin projections.
export async function up(knex) {
  await knex.schema.createTable('application_receipts', table => {
    table.string('digest', 64).primary()
    table.string('application_id', 36).notNullable().unique()
    table.foreign('application_id').references('id').inTable('applications').onDelete('CASCADE')
  })
}

export async function down() {
  throw new Error('Forward-only migration: do not invalidate previously issued receipts')
}
