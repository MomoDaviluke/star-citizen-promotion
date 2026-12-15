/**
 * @file Swagger 配置
 * @description API 文档自动生成配置
 * @module server/config/swagger
 */

import { Application, Request, Response } from 'express'
import { generateOpenApiDocument } from '../contracts/openapi.js'
import swaggerUi from 'swagger-ui-express'

const specs = generateOpenApiDocument()

export function setupSwagger(app: Application): void {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, {
    explorer: true,
    customCss: '.swagger-ui .topbar { display: none }'
  }))

  app.get('/api-docs.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json')
    res.send(specs)
  })
}

export default specs
