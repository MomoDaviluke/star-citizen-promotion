// 旧版 Knex 建表漏掉了审核备注，启动时通过 schema.ts 创建的表可能已有该列。
export async function up(knex) {
  if (await knex.schema.hasColumn('applications', 'note')) return
  await knex.schema.alterTable('applications', table => {
    table.text('note').nullable()
  })
}

export async function down() {
  // 无法区分原有列和本次新增的列，回滚时保留兼容字段及已有审核记录。
}
