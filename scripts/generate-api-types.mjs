import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const { components } = JSON.parse(readFileSync(new URL('../docs/openapi.json', import.meta.url), 'utf8'))

function render(schema, depth = 0) {
  const nested = value => render(value, depth + 1)
  if (schema.$ref) return schema.$ref.split('/').at(-1)
  if ('const' in schema) return JSON.stringify(schema.const)
  if (schema.enum) return schema.enum.map(value => JSON.stringify(value)).join(' | ')
  if (schema.anyOf) return schema.anyOf.map(nested).join(' | ')
  if (Array.isArray(schema.type)) return schema.type.map(type => nested({ ...schema, type })).join(' | ')
  switch (schema.type) {
    case 'array': return 'Array<' + nested(schema.items) + '>'
    case 'integer': return 'number'
    case 'object': {
      if (!schema.properties) return 'Record<string, ' + nested(schema.additionalProperties ?? {}) + '>'
      const indent = '  '.repeat(depth)
      const fields = Object.entries(schema.properties).map(([key, field]) => {
        const optional = schema.required?.includes(key) ? '' : '?'
        return indent + '  ' + JSON.stringify(key) + optional + ': ' + nested(field)
      })
      return '{\n' + fields.join('\n') + '\n' + indent + '}'
    }
    case undefined:
      if (Object.keys(schema).length) throw new Error('Unsupported schema ' + JSON.stringify(schema))
      return 'unknown'
    default: return schema.type
  }
}

const output = [
  '// Generated from docs/openapi.json by npm run types:generate. Do not edit.',
  'export type ApiSuccess<T> = Success & { data: T }',
  'export type ApiResponse<T> = ApiSuccess<T> | Error',
  ...Object.entries(components.schemas).map(([name, schema]) => 'export type ' + name + ' = ' + render(schema))
].join('\n\n') + '\n'

if (process.argv.includes('--stdout')) process.stdout.write(output)
else {
  const directory = new URL('../src/types/', import.meta.url)
  mkdirSync(directory, { recursive: true })
  writeFileSync(new URL('api.d.ts', directory), output)
}
