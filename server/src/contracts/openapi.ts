import { z } from 'zod'
import { schemas } from './schemas.js'

type Schema = keyof typeof schemas
type Options = {
  body?: Schema
  auth?: 'user' | 'refresh' | 'mcp'
  status?: number
  query?: string[]
}

const user = { auth: 'user' } as const
const page = ['page', 'limit']
const monitorPage = ['limit', 'offset']
const filters = [...page, 'status']
const dates = ['startDate', 'endDate', 'status']
const security = {
  user: [{ cookieAuth: [] }, { bearerAuth: [] }],
  refresh: [{ refreshCookie: [] }],
  mcp: [{ mcpAuth: [] }, {}]
}
const ref = (name: Schema) => ({ schema: { $ref: '#/components/schemas/' + name } })
const json = (name: Schema) => ({ 'application/json': ref(name) })

export function generateOpenApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {}
  function route(method: string, path: string, response: Schema, options: Options = {}) {
    const url = path.startsWith('/health') ? path : '/api/v1' + path
    const status = options.status ?? 200
    const content = response === 'Calendar' ? { 'text/calendar': ref(response) }
      : response === 'Stream' ? { 'text/event-stream': ref(response) }
      : response === 'ActivityExport' ? { ...json(response), 'text/csv': { schema: { type: 'string' } } }
      : json(response)
    const parameters = [
      ...Array.from(path.matchAll(/\{(\w+)\}/g), ([, name]) => ({ name, in: 'path', required: true, schema: { type: 'string' } })),
      ...(options.query ?? []).map(name => ({ name, in: 'query', schema:
        ['page','limit','offset','points'].includes(name) ? { type: 'integer', minimum: name === 'offset' ? 0 : 1 }
          : name === 'format' ? { type: 'string', enum: ['json','csv'] } : { type: 'string' } }))
    ]
    const headers = {
      'X-Request-ID': { schema: { type: 'string' } },
      'X-Trace-Id': { schema: { type: 'string', pattern: '^[0-9a-f]{32}$' } }
    }
    paths[url] ??= {}
    paths[url][method] = {
      operationId: method + path.replace(/[{}]/g, '').replace(/[-/](\w)/g, (_, c: string) => c.toUpperCase()),
      tags: [path.split('/')[1]], parameters, security: options.auth ? security[options.auth] : [],
      ...(options.body && { requestBody: { required: true, content: json(options.body) } }),
      responses: {
        [status]: { description: response, headers, ...(status !== 204 && { content }) },
        ...(['Health','Ready'].includes(response) && { 503: { description: 'Not ready', content } }),
        ...(response === 'RpcResponse' && {
          400: { description: 'Invalid request', content }, 500: { description: 'Internal error', content }
        }),
        default: { description: 'Error', headers, content: json('Error') }
      }
    }
  }
  route('get','/health','Health')
  route('get','/health/live','Live')
  route('get','/health/ready','Ready')
  route('post','/auth/register','Auth',{ body: 'Register', status: 201 })
  route('post','/auth/login','Auth',{ body: 'Login' })
  route('post','/auth/refresh','Refreshed',{ auth: 'refresh' })
  route('post','/auth/logout','Success',user)
  route('get','/auth/me','User',user)
  route('put','/auth/profile','User',{ ...user, body: 'Profile' })
  route('put','/auth/password','Success',{ ...user, body: 'Password' })
  route('get','/auth/sessions','Devices',user)
  route('delete','/auth/sessions/{id}','Success',user)
  route('post','/auth/password-reset','Success',{ body: 'Forgot' })
  route('post','/auth/password-reset/{token}','Success',{ body: 'Reset' })
  route('post','/auth/mfa/setup','Enrollment',user)
  route('post','/auth/mfa/verify','Mfa',{ ...user, body: 'Verify' })
  route('post','/auth/mfa/disable','Mfa',{ ...user, body: 'Disable' })
  route('post','/applications','Submitted',{ body: 'Apply', status: 201 })
  route('post','/applications/status','ApplicationStatus',{ body: 'Receipt' })
  route('post','/applications/search','Applications',{ ...user, body: 'Search' })
  route('get','/applications','Applications',{ ...user, query: filters })
  route('get','/applications/{id}','Application',user)
  route('put','/applications/{id}/status','Application',{ ...user, body: 'Review' })
  route('delete','/applications/{id}','Success',user)
  for (const [path, list, item, update, query] of [
    ['/fleet','Fleet','Ship','patch',[...filters,'category','sortBy','order']],
    ['/events','Events','Event','patch',[...page,...dates,'creatorId']],
    ['/members','Members','Member','put',filters],
    ['/pilots','Pilots','Pilot','put',filters],
    ['/projects','Projects','Project','put',filters]
  ] as const) {
    route('get',path,list,{ query: [...query] })
    route('get',path + '/{id}',item)
    route('post',path,item,{ ...user, body: `${item}Create`, status: 201 })
    route(update,path + '/{id}',item,{ ...user, body: `${item}Update` })
    route('delete',path + '/{id}','Success',user)
  }
  route('get','/fleet/stats','FleetStats')
  route('get','/events/export','Calendar',{ query: dates })
  route('get','/events/{id}/ics','Calendar')
  route('post','/events/{id}/join','Event',user)
  route('post','/events/{id}/leave','Event',user)
  route('get','/stats','Stats')
  route('get','/settings','Settings')
  route('put','/settings','Settings',{ ...user, body: 'SettingsUpdate' })
  route('get','/activity-logs','ActivityLogs',{ ...user, query: [...page,'action','userId'] })
  route('get','/activity-logs/export','ActivityExport',{ ...user, query: ['action','userId','from','to','format'] })
  route('get','/monitor/metrics','MonitorMetrics',{ ...user, query: ['points'] })
  route('get','/monitor/health','MonitorHealth',user)
  route('get','/monitor/alerts','Alerts',{ ...user, query: [...monitorPage,'status','severity','rule'] })
  route('post','/monitor/alerts/{id}/ack','Alert',user)
  route('post','/monitor/reports','ReportSaved',{ body: 'Report', status: 201 })
  route('get','/monitor/reports','Reports',{ ...user, query: [...monitorPage,'requestId'] })
  route('get','/ai/health','AiHealth')
  route('post','/ai/retrieve','Rag',{ body: 'Retrieve' })
  route('post','/ai/recruiter/session','Session')
  route('post','/ai/recruiter/chat','Stream',{ body: 'RecruiterChat' })
  route('post','/ai/recruiter/suggest','Suggestions',{ body: 'Suggest' })
  route('post','/ai/agent/chat','Stream',{ body: 'AgentChat' })
  route('get','/mcp','McpDiscovery')
  route('post','/mcp','RpcResponse',{ auth: 'mcp', body: 'RpcRequest' })
  route('get','/admin/cache-stats','CacheStats',user)
  route('post','/admin/clear-cache','CacheCleared',{ ...user, body: 'AdminAction' })
  route('post','/admin/reset-db','Success',{ ...user, body: 'AdminAction' })
  route('post','/rum','Success',{ body: 'Rum', status: 204 })
  route('post','/analytics','Success',{ body: 'Analytics', status: 204 })

  const definitions = Object.fromEntries(Object.entries(schemas).map(([key, schema]) => {
    const jsonSchema = z.toJSONSchema(schema, { io: 'input', target: 'draft-2020-12' })
    delete jsonSchema.$schema
    return [key, jsonSchema]
  }))
  return {
    openapi: '3.1.0', info: { title: 'Star Citizen Promotion API', description: '星际公民战队宣传网站 API 文档', version: '1.0.0' }, paths,
    components: {
      schemas: definitions,
      securitySchemes: {
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'auth_token' },
        refreshCookie: { type: 'apiKey', in: 'cookie', name: 'refresh_token' },
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        mcpAuth: { type: 'http', scheme: 'bearer', description: '配置 MCP_API_KEYS 时必须提供独立密钥' }
      }
    }
  }
}
