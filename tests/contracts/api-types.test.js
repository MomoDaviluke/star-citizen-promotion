import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { it, expect } from 'vitest'

it('keeps all DTOs in sync with OpenAPI', () => {
  const generated = execFileSync(process.execPath, ['scripts/generate-api-types.mjs', '--stdout'], { encoding: 'utf8' })
  expect(readFileSync('src/types/api.d.ts', 'utf8').replaceAll('\r\n', '\n')).toBe(generated)
  for (const name of Object.keys(JSON.parse(readFileSync('docs/openapi.json', 'utf8')).components.schemas)) {
    expect(generated).toContain('\nexport type ' + name + ' =')
  }
})
