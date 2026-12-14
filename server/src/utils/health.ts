export function healthResponse(checks: { database: boolean; poolStatus: unknown }, nodeEnv: string) {
  const summary = { status: checks.database ? 'ok' : 'degraded', timestamp: new Date().toISOString() }
  if (nodeEnv === 'production') return summary
  return { ...summary, uptime: Math.round(process.uptime()), checks }
}
