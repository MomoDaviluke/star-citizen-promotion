import { getRedis, redisCircuit, sharedRedisEnabled } from './redisClient.js'
import logger from '../../utils/logger.js'
import { ApiError } from '../../middleware/errorHandler.js'

const script = `
local req = tonumber(redis.call('GET', KEYS[1]) or 0)
local tok = tonumber(redis.call('GET', KEYS[2]) or 0)
local r, t, add = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
if add == 0 then
  if (r > 0 and req >= r) or (t > 0 and tok >= t) then return {0,req,tok} end
  req = redis.call('INCR', KEYS[1])
  redis.call('EXPIRE', KEYS[1], 172800)
else
  tok = redis.call('INCRBY', KEYS[2], add)
  redis.call('EXPIRE', KEYS[2], 172800)
end
return {1,req,tok}`

const day = () => new Date().toISOString().slice(0, 10)
function limit(value?: string) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
}

export class TokenBudget {
  private counts = new Map<string, { requests: number; tokens: number }>()
  private warned = 0
  constructor(private requests = limit(process.env.LLM_DAILY_REQUEST_LIMIT),
    private tokens = limit(process.env.LLM_DAILY_TOKEN_LIMIT)) {}

  async acquire() {
    const date = day()
    if (!await this.update(date, 0)) {
      throw Object.assign(new ApiError(429, '今日 AI 配额已用尽'), { code: 'LLM_BUDGET_EXCEEDED' })
    }
    return date
  }
  async charge(amount: number, date = day()) {
    if (amount > 0) await this.update(date, Math.ceil(amount))
  }
  private async update(date: string, amount: number) {
    if (!this.requests && !this.tokens) return true
    for (const key of this.counts.keys()) if (Date.parse(key) < Date.now() - 172800000) this.counts.delete(key)
    const local = this.counts.get(date) ?? { requests: 0, tokens: 0 }
    this.counts.set(date, local)
    if (sharedRedisEnabled()) {
      try {
        const [ok, requests, tokens] = await redisCircuit.execute(() => getRedis().eval(script, 2,
          'llm:budget:req:' + date, 'llm:budget:tok:' + date, this.requests, this.tokens, amount)) as number[]
        local.requests = Math.max(local.requests, requests)
        local.tokens = Math.max(local.tokens, tokens)
        return !!ok
      } catch { /* Fall through to bounded process counters. */ }
    }
    if (Date.now() - this.warned > 60000) {
      logger.warn('Redis 不可用，AI 配额使用进程内计数')
      this.warned = Date.now()
    }
    if (amount) local.tokens += amount
    else {
      if ((this.requests && local.requests >= this.requests) || (this.tokens && local.tokens >= this.tokens)) return false
      local.requests++
    }
    return true
  }
}
export const budget = new TokenBudget()
