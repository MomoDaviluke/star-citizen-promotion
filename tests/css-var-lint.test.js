import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'

function lint(root) {
  return spawnSync(process.execPath, ['scripts/css-var-lint.mjs', root], { encoding: 'utf8' })
}

test('当前仓库的 CSS 变量引用均有定义', () => {
  const result = lint(process.cwd())
  expect(result.status, result.stderr).toBe(0)
})

test('识别跨文件局部和动态定义，仍拒绝未定义的变量', () => {
  const root = mkdtempSync(join(tmpdir(), 'css-var-lint-'))
  try {
    const src = join(root, 'src')
    mkdirSync(src)
    writeFileSync(join(src, 'variables.css'), ':root { --global: red }')
    writeFileSync(join(src, 'motion.js'), "el.style.setProperty('--motion', '1px')")
    writeFileSync(join(src, 'Card.vue'), `
      <template><div :style="{ '--inline': value }" /></template>
      <style scoped>.card { --local: var(--global); color: var(--theme) }</style>
    `)
    writeFileSync(join(src, 'a.css'), '.a { --theme: var(--local); margin: var(--motion) var(--inline) }')
    expect(lint(root).status).toBe(0)
    writeFileSync(join(src, 'bad.css'), '/* --non-existent-test-var: red */ .bad { color: var(--non-existent-test-var) }')
    const result = lint(root)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('--non-existent-test-var')
    expect(result.stderr).toContain('bad.css:1')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
