import client from 'prom-client'

// Keep the registry independent of the pool, logger and HTTP middleware to avoid ESM cycles.
export const register = new client.Registry()
const registers = [register]
export const slowQueries = new client.Counter({ registers, name: 'db_slow_queries_total', help: 'Queries over the configured threshold' })
export const breakerState = new client.Gauge({ registers, name: 'circuit_breaker_state', help: 'Closed 0, half open 1, open 2', labelNames: ['name'] })
export const cacheRequests = new client.Counter({ registers, name: 'cache_requests_total', help: 'Public HTTP cache lookups', labelNames: ['result'] })
export const llmRequests = new client.Counter({ registers, name: 'llm_requests_total', help: 'Provider attempts', labelNames: ['provider', 'status'] })
export const firstToken = new client.Histogram({
  registers, name: 'llm_first_token_duration_seconds', help: 'Time to first nonempty text chunk',
  labelNames: ['provider'], buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30]
})
export const wsConnections = new client.Gauge({ registers, name: 'ws_active_connections', help: 'Accepted WebSocket connections' })
export const applications = new client.Counter({ registers, name: 'applications_submitted_total', help: 'Committed applications' })
export const deprecatedRequests = new client.Counter({ registers, name: 'deprecated_api_requests_total', help: 'Unversioned API traffic', labelNames: ['route'] })
let quotaDay = ''
const quotaUsage = new client.Gauge({
  collect() {
    if (quotaDay !== new Date(Date.now()).toISOString().slice(0, 10)) this.reset()
  },
  registers, name: 'llm_daily_quota_ratio', help: 'Fraction of UTC daily budget used', labelNames: ['resource']
})

export function reportQuota(date: string, requests: number, tokens: number, requestLimit: number, tokenLimit: number) {
  if (date !== new Date(Date.now()).toISOString().slice(0, 10)) return
  quotaDay = date
  if (requestLimit) quotaUsage.set({ resource: 'requests' }, requests / requestLimit)
  if (tokenLimit) quotaUsage.set({ resource: 'tokens' }, tokens / tokenLimit)
}

export const mcpRequests = new client.Counter({ registers, name: 'mcp_requests_total', help: 'MCP HTTP JSON-RPC requests' })
