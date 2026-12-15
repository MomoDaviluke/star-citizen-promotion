import { z } from 'zod'

const text = z.string()
const required = text.min(1)
const count = z.int().nonnegative()
const decimal = z.union([z.number(), text.regex(/^-?\d+(\.\d+)?$/)])
const dict = z.record(text, z.unknown())
const success = z.object({ success: z.literal(true), message: text.optional() })
const data = <T extends z.ZodType>(schema: T) => success.extend({ data: schema })
const pagination = z.object({ total: count, limit: count, offset: count, hasMore: z.boolean() })
const list = <T extends z.ZodType>(schema: T) => data(z.array(schema)).extend({ pagination })
const email = z.email()
const password = text.min(8).regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
const username = text.min(3).max(20)
const totpCode = text.regex(/^\d{6}$/)
const user = z.object({ id: required, username: text, email: text, role: text, avatar: text.nullish(),
  mfaEnabled: z.boolean(), permissions: z.array(text), created_at: text.optional() })
const receipt = text.regex(/^[0-9a-f]{64}$/)
const status = z.enum(['pending', 'approved', 'rejected'])
const application = z.object({ id: required, name: text, email: text, status, created_at: text,
  discord: text.nullish(), experience: text.nullish(), availability: text.nullish(), reason: text.nullish(),
  note: text.nullish(), reviewed_by: text.nullish(), reviewed_at: text.nullish(), reviewer_name: text.nullish() })
const ship = z.object({ name: required, ship: required, callsign: text.optional(), image: text.optional(),
  category: z.enum(['combat','transport','explore','support']).optional(), description: text.optional(),
  status: z.enum(['available','borrowed','inMission','maintenance']).optional(), value: count.optional() })
const event = z.object({ title: required, start_time: required, end_time: text.nullish(), description: text.optional(),
  location: text.optional(), status: z.enum(['upcoming','ongoing','completed','cancelled']).optional() })
const member = z.object({ name: required, role: required, intro: text.optional(), avatar: text.optional(),
  joinDate: text.optional(), status: z.enum(['active','inactive','retired']).optional() })
const pilot = z.object({ name: required, callsign: required, ship: required, missions: count.optional(),
  kills: count.optional(), description: text.optional(), image: text.optional(), status: z.enum(['active','inactive','kia']).optional() })
const project = z.object({ name: required, period: text.optional(), description: text.optional(),
  status: z.enum(['planning','active','completed','cancelled']).optional(), progress: count.max(100).optional(), participants: count.optional() })
const row = { id: required, created_at: text.optional() }
const shipRow = ship.extend({ ...row, callsign: text.nullish(), image: text.nullish(), description: text.nullish(), value: decimal })
const eventRow = event.extend({ id: required, description: text.nullish(), location: text.nullish(),
  participantCount: count, joined: z.boolean(), isCreator: z.boolean() })
const memberRow = member.omit({ joinDate: true }).extend({ ...row, intro: text.nullish(), avatar: text.nullish(), join_date: text.nullish() })
const pilotRow = pilot.extend({ ...row, image: text.nullish(), description: text.nullish() })
const projectRow = project.extend({ ...row, period: text.nullish(), description: text.nullish() })
const settings = z.object({ siteName: text.max(1000), siteDescription: text.max(1000), contactEmail: text.max(1000) }).partial()
const activity = z.object({ id: required, action: text, user_id: text.nullable(), entity_type: text.nullable(),
  entity_id: text.nullable(), created_at: text, details: z.unknown(), username: text.nullish() })
const alert = z.object({
  id: required, rule: text, severity: z.enum(['warn','critical']), status: z.enum(['active','acked','resolved']),
  metricValue: z.number(), threshold: z.number(), hitCount: count, message: text,
  createdAt: count, updatedAt: count, resolvedAt: count.nullable(), ackBy: text.nullable(),
  snapshot: z.object({ sample: dict, recentErrors: z.array(dict), triggeredAt: count })
})
const report = z.object({ requestId: text.nullish(), message: text.nullish(), browser: dict.nullish(), payload: dict.nullish(),
  category: z.enum(['frontend_error','slow_page','api_failure','manual']).optional() })
const history = z.array(z.object({ role: text, content: text })).optional()
const message = required.max(500)
const rpc = z.object({ jsonrpc: z.literal('2.0'), id: z.union([text, z.number(), z.null()]) })
const rum = z.object({ metric: z.enum(['LCP','CLS','INP','FCP','TTFB','FID']), value: z.number() })
const analytics = z.object({ event: required, properties: dict.optional() })

export const schemas = {
  Success: success,
  Error: z.object({ success: z.literal(false).optional(), error: text, errors: z.array(dict).nullish(),
    code: text.optional(), timestamp: text.optional() }),
  Live: z.object({ status: z.literal('ok') }),
  Ready: z.object({ status: z.enum(['ok','not ready']), checks: dict.optional() }),
  Health: z.object({ status: z.enum(['ok','degraded']), timestamp: text, uptime: count.optional(), checks: dict.optional() }),
  Register: z.object({ username: username.regex(/^[a-zA-Z0-9_\u4e00-\u9fa5]+$/), email, password }),
  Login: z.object({ email, password: required, totpCode: totpCode.optional() }),
  Auth: data(z.object({ user })), User: data(user), Profile: z.object({ username: username.optional(), avatar: text.nullish() }),
  Password: z.object({ currentPassword: required, newPassword: password }),
  Forgot: z.object({ email }), Reset: z.union([z.object({ password: password.max(72) }), z.object({ newPassword: password.max(72) })]),
  Refreshed: data(z.object({ refreshed: z.literal(true) })),
  Devices: data(z.array(z.object({ id: required, userAgentSummary: text.nullable(), lastActiveAt: text,
    createdAt: text, expiresAt: text, isCurrent: z.boolean() }))),
  Enrollment: data(z.object({ secret: required, uri: required })), Verify: z.object({ totpCode }),
  Disable: z.object({ totpCode, currentPassword: required }), Mfa: data(z.object({ mfaEnabled: z.boolean() })),
  Apply: z.object({ name: required.max(50), email: email.max(100), discord: text.max(50).optional(),
    experience: text.max(500).optional(), availability: text.max(50).optional(), reason: text.max(500).optional() }),
  Submitted: data(z.object({ id: required, status, createdAt: text, receipt })),
  Receipt: z.object({ receipt }), ApplicationStatus: data(z.object({ status, created_at: text }).nullable()),
  Applications: list(application), Application: data(application), Review: z.object({ status, note: text.optional() }),
  Search: z.object({ search: text.max(100), status, page: z.int().positive(), limit: z.int().positive().max(200) }).partial(),
  ShipCreate: ship, ShipUpdate: ship.partial(), Ship: data(shipRow), Fleet: list(shipRow),
  FleetStats: data(z.object({ totalShips: count, totalValue: decimal, byCategory: z.record(text,count), byStatus: z.record(text,count) })),
  EventCreate: event, EventUpdate: event.partial(), Event: data(eventRow), Events: list(eventRow),
  MemberCreate: member, MemberUpdate: member.omit({ joinDate: true }).partial(), Member: data(memberRow), Members: list(memberRow),
  PilotCreate: pilot, PilotUpdate: pilot.partial(), Pilot: data(pilotRow), Pilots: list(pilotRow),
  ProjectCreate: project, ProjectUpdate: project.partial(), Project: data(projectRow), Projects: list(projectRow),
  Settings: data(settings), SettingsUpdate: settings.strict(),
  Stats: data(z.object({ stats: z.array(z.object({ id: count, title: text, value: decimal, icon: text, sort_order: count })),
    summary: z.object({ activeMembers: count, activeProjects: count, activePilots: count, totalMissions: decimal }) })),
  ActivityLogs: list(activity), ActivityExport: z.array(activity),
  MonitorMetrics: data(z.object({ latest: dict.nullable(), history: z.array(dict), rules: z.array(dict),
    alerts: z.object({ active: count, critical: count, latest: z.array(alert) }), requests: dict, scheduler: dict.nullable() })),
  MonitorHealth: data(z.object({ scheduler: dict.nullable(), collector: dict, note: text.nullable() })),
  Alerts: data(z.array(alert)), Alert: data(alert), Report: report, ReportSaved: data(z.object({ id: required })),
  Reports: data(z.array(report.extend({ id: required, createdAt: count }))),
  AiHealth: z.object({ status: z.literal('ok'), providers: z.array(text), models: z.record(text,text) }),
  Retrieve: z.object({ question: message, history, sourceType: text.optional() }),
  Rag: z.object({ content: text, sources: z.array(z.object({ id: z.union([text,count]), content: text, sourceType: text,
    sourceId: text, metadata: dict, similarity: z.number() })), usage: z.object({ totalTokens: count }).optional() }),
  Session: z.object({ sessionId: required, welcome: text }), RecruiterChat: z.object({ sessionId: required, message }),
  Suggest: z.object({ sessionId: required }), Suggestions: z.object({ suggestions: z.array(text) }),
  AgentChat: z.object({ message, history }), Stream: text.describe('SSE: token, tool_call, metadata, done, error'),
  McpDiscovery: z.object({ authRequired: z.boolean(), server: text, transport: text, usage: text }),
  RpcRequest: rpc.extend({ method: required, params: dict.optional() }),
  RpcResponse: z.union([rpc.extend({ result: z.unknown() }), rpc.extend({ error: z.object({ code: z.int(), message: text, data: z.unknown().optional() }) })]),
  AdminAction: z.object({ confirmPassword: required }),
  Calendar: text, CacheStats: data(dict), CacheCleared: success.extend({ mode: text }),
  Rum: z.union([rum,z.array(rum)]), Analytics: z.union([analytics,z.array(analytics)])
}
