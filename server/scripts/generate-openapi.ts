import { writeFileSync } from 'node:fs'
import { generateOpenApiDocument } from '../src/contracts/openapi.js'

const doc = generateOpenApiDocument()
writeFileSync(new URL('../../docs/openapi.json', import.meta.url), JSON.stringify(doc, null, 2) + '\n')
console.info('OpenAPI', doc.openapi, Object.keys(doc.paths).length, 'paths,', Object.keys(doc.components.schemas).length, 'schemas')
