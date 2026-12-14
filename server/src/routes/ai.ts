import { sendBudgetError } from '../middleware/errorHandler.js'
/**
 * @file AI 路由
 * @description /api/v1/ai/* 接口(Phase 0: health + retrieve)
 * @module server/routes/ai
 */

import { Router, type Request, type Response } from 'express'
import { trackStream } from '../utils/activeStreams.js'
import logger from '../utils/logger.js'
import rateLimit from 'express-rate-limit'
import { buildLimiterOptions } from '../middleware/rateLimiters.js'
import { aiConfig } from '../config/ai.js'
import { getRegistry } from '../services/ai/providers/index.js'
import type { RagService } from '../services/ai/ragService.js'
import { RecruiterService } from '../services/ai/recruiterService.js'
import type { McpAgentService } from '../services/ai/mcpAgentService.js'

export interface AiRouterDeps {
  ragService: RagService
  recruiterService?: RecruiterService
  /** MCP Agent 服务(可选;未注入时 /agent/* 返回 503) */
  agentService?: McpAgentService
}

// POST 请求体读完不代表客户端断开；只监听尚未正常结束的响应。
function responseSignal(res: Response): AbortSignal {
  if (res.req?.signal) return res.req.signal
  const controller = new AbortController()
  res.once('close', () => {
    if (!res.writableEnded) controller.abort()
  })
  return controller.signal
}

function cannotReply(res: Response, signal = res.req?.signal) {
  return res.headersSent || res.locals.timedOut || signal?.aborted || res.destroyed || res.writableEnded
}

function startStream(res: Response): AbortSignal {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-store, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  return trackStream(res, responseSignal(res))
}

function endStreamWithError(res: Response, emitted: boolean) {
  if (res.destroyed || res.writableEnded) return
  const error = emitted ? '回答中断，请重试' : 'AI 服务暂时不可用'
  res.end(`event: error\ndata: ${JSON.stringify({ error })}\n\n`)
}

function sanitizeHistory(history: unknown) {
  const messages: { role: 'user' | 'assistant'; content: string }[] = []
  if (!Array.isArray(history)) return messages
  for (const item of history) {
    if ((item?.role !== 'user' && item?.role !== 'assistant') || typeof item.content !== 'string') continue
    if (item.content.length > 2000) continue
    messages.push({ role: item.role, content: item.content })
  }
  return messages.slice(-12)
}

export function createAiRouter(deps: AiRouterDeps): Router {
  const router = Router()
  router.use((_req, res, next) => {
    if (cannotReply(res)) return
    res.set('Cache-Control', 'private, no-store')
    next()
  })

  /**
   * AI 招募官限流器
   * @description inline 定义以满足 CodeQL 静态分析(SEC-12)
   *              未登录: 10 次/分钟/IP
   */
  const recruiterLimiter = rateLimit(buildLimiterOptions({
    prefix: 'recruiter',
    windowMs: 60 * 1000,
    max: 10,
    message: { error: '请求过于频繁,请稍后再试' },
    standardHeaders: true,
    legacyHeaders: false,
  }))

  /**
   * MCP Agent 限流器
   * @description Agent 单次对话可能触发多轮 LLM 调用与工具执行,成本更高,限流更紧:
   *              6 次/分钟/IP
   */
  const agentLimiter = rateLimit(buildLimiterOptions({
    prefix: 'agent',
    windowMs: 60 * 1000,
    max: 6,
    message: { error: '请求过于频繁,请稍后再试' },
    standardHeaders: true,
    legacyHeaders: false,
  }))

  /**
   * GET /api/v1/ai/health
   * AI 服务健康检查
   */
  router.get('/health', (_req: Request, res: Response) => {
    const registry = getRegistry()
    const providers = Object.keys(registry)
    res.json({
      status: 'ok',
      providers,
      models: aiConfig.models,
    })
  })

  /**
   * POST /api/v1/ai/retrieve
   * RAG 检索 + 回答
   */
  router.post('/retrieve', rateLimit(buildLimiterOptions({ prefix: 'retrieve', windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false })), async (req: Request, res: Response) => {
    if (cannotReply(res)) return
    const { question, history, sourceType } = req.body ?? {}
    const safeHistory = sanitizeHistory(history)
    if (typeof question === 'string' && question.length > 500) {
      res.status(400).json({ error: '问题最多 500 字' })
      return
    }
    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: 'question is required and must be a string' })
      return
    }

    const signal = responseSignal(res)
    try {
      const result = await deps.ragService.query({
        signal,
        question,
        history: safeHistory,
        guild: { guildName: process.env.GUILD_NAME || 'Star Citizen 战队' },
        sourceType,
      })
      if (!cannotReply(res, signal)) res.json(result)
    } catch (error) {
      if (sendBudgetError(error, res)) return
      if (cannotReply(res, signal)) return
      logger.error('[AI /retrieve] unavailable')
      res.status(500).json({ error: 'AI 服务暂时不可用' })
    }
  })

  /**
   * POST /api/v1/ai/recruiter/session
   * 创建新会话
   */
  router.post('/recruiter/session', rateLimit(buildLimiterOptions({ prefix: 'session', windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false })), async (_req: Request, res: Response) => {
    if (cannotReply(res)) return
    if (!deps.recruiterService) {
      res.status(503).json({ error: '招募官服务未启用' })
      return
    }
    const signal = responseSignal(res)
    try {
      const result = await deps.recruiterService.initSession()
      if (!cannotReply(res, signal)) res.json(result)
    } catch (error) {
      if (sendBudgetError(error, res)) return
      if (cannotReply(res, signal)) return
      logger.error('[AI /recruiter/session] unavailable')
      res.status(503).json({ error: '会话服务暂时不可用，请稍后重试' })
    }
  })

  /**
   * POST /api/v1/ai/recruiter/chat
   * SSE 流式对话
   */
  router.post('/recruiter/chat', recruiterLimiter, async (req: Request, res: Response) => {
    if (cannotReply(res)) return
    if (!deps.recruiterService) {
      res.status(503).json({ error: '招募官服务未启用' })
      return
    }

    const { sessionId, message } = req.body
    if (!sessionId || typeof sessionId !== 'string') {
      res.status(400).json({ error: 'sessionId is required' })
      return
    }
    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'message is required' })
      return
    }
    if (message.length > 500) {
      res.status(400).json({ error: '消息过长(最多 500 字)' })
      return
    }

    const signal = startStream(res)
    let emitted = false

    try {
      // 获取画像用于 metadata 事件
      const session = await deps.recruiterService['sessionStore'].getSession(sessionId)
      if (signal.aborted) return
      let profile = session?.profile || { playStyle: [], timeCommit: '', shipPref: [], skillLevel: '' }

      for await (const token of deps.recruiterService.chatStream(sessionId, message, signal)) {
        if (signal.aborted) return
        emitted = true
        res.write(`event: token\ndata: ${JSON.stringify({ content: token })}\n\n`)
      }

      if (signal.aborted) return
      // 流结束后发送画像更新
      const updatedSession = await deps.recruiterService['sessionStore'].getSession(sessionId)
      if (signal.aborted) return
      if (updatedSession) {
        profile = updatedSession.profile
      }

      res.write(`event: metadata\ndata: ${JSON.stringify({ profile, turnCount: updatedSession?.turnCount || 0 })}\n\n`)
      res.write(`event: done\ndata: ${JSON.stringify({ sessionId })}\n\n`)
      res.end()
    } catch (error) {
      if (sendBudgetError(error, res)) return
      if (!signal.aborted) endStreamWithError(res, emitted)
    }
  })

  /**
   * POST /api/v1/ai/recruiter/suggest
   * 获取推荐问题
   */
  router.post('/recruiter/suggest', async (req: Request, res: Response) => {
    if (cannotReply(res)) return
    if (!deps.recruiterService) {
      res.status(503).json({ error: '招募官服务未启用' })
      return
    }

    const sessionId = req.body?.sessionId
    if (!sessionId || typeof sessionId !== 'string') {
      res.status(400).json({ error: 'sessionId is required' })
      return
    }

    const signal = responseSignal(res)
    try {
      const result = await deps.recruiterService.getSuggestions(sessionId)
      if (!cannotReply(res, signal)) res.json(result)
    } catch (error) {
      if (sendBudgetError(error, res)) return
      if (cannotReply(res, signal)) return
      logger.error('[AI /recruiter/suggest] unavailable')
      res.status(500).json({ error: '获取推荐失败' })
    }
  })

  /**
   * POST /api/v1/ai/agent/chat
   * MCP Agent 流式对话(SSE)
   * @description Agent 循环:LLM 决策 → MCP 工具调用 → 结果回填 → 流式生成。
   *              事件: token(文本片段) / tool_call(工具轨迹) / metadata / done / error
   */
  router.post('/agent/chat', agentLimiter, async (req: Request, res: Response) => {
    if (cannotReply(res)) return
    if (!deps.agentService) {
      res.status(503).json({ error: 'Agent 服务未启用' })
      return
    }

    const { message, history } = req.body
    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'message is required' })
      return
    }
    if (message.length > 500) {
      res.status(400).json({ error: '消息过长(最多 500 字)' })
      return
    }
    // history 白名单校验:仅接受 role/content 结构
    const safeHistory = sanitizeHistory(history)

    const signal = startStream(res)
    let emitted = false

    try {
      const toolCalls: unknown[] = []
      for await (const ev of deps.agentService.chatStream(message, safeHistory, signal)) {
        if (signal.aborted) return
        if (ev.type === 'token') {
          emitted = true
          res.write(`event: token\ndata: ${JSON.stringify({ content: ev.content })}\n\n`)
        } else if (ev.type === 'tool_call' && ev.toolCall) {
          toolCalls.push(ev.toolCall)
          res.write(`event: tool_call\ndata: ${JSON.stringify(ev.toolCall)}\n\n`)
        }
      }

      if (signal.aborted) return
      res.write(`event: metadata\ndata: ${JSON.stringify({ toolCalls })}\n\n`)
      res.write(`event: done\ndata: ${JSON.stringify({ ok: true })}\n\n`)
      res.end()
    } catch (error) {
      if (sendBudgetError(error, res)) return
      if (!signal.aborted) endStreamWithError(res, emitted)
    }
  })

  return router
}
