import type * as Api from '@/types/api'
type StreamData = { content?: string; error?: string; name?: string; profile?: Record<string, unknown>; turnCount?: number; toolCalls?: unknown[] }
type Message = { role: string; content: string; incomplete?: boolean; toolCall?: StreamData }
type EventHandler = (event: string, data: StreamData, assistant: Message) => void

/**
 * AI 对话和 Agent 共用的流式请求。协议以空行分帧，不依赖网络分块；
 * 只有 done 表示完成，读到 EOF 不能把中断的回答当作成功。
 */
import { reactive, ref } from 'vue'
import { trackEvent } from '@/services/analyticsService'
import { CHAT_EVENTS } from '../../server/src/shared/chatAnalytics.js'

const INTERRUPTED = '通讯中断,请重试'

/** @param {ReadableStream<Uint8Array>} body @param {AbortSignal} signal */
async function* readEvents(body: ReadableStream<Uint8Array>, signal: AbortSignal) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event = ''
  let lines: string[] = []
  const cancel = () => reader.cancel?.().catch(() => {})
  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (signal.aborted) return
      buffer += decoder.decode(value, { stream: !done })
      // 留下分片尾部的 CR，等下一个分片确定是否 CRLF。
      if (done && buffer.endsWith('\r')) buffer += '\n'
      const parts = buffer.split(/\r\n|\n|\r(?!$)/)
      buffer = parts.pop() || ''
      for (const line of parts) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) lines.push(line.slice(5).replace(/^ /, ''))
        else if (line === '') {
          if (lines.length) {
            let data: StreamData | undefined
            try {
              data = JSON.parse(lines.join('\n'))
            } catch {
              if (event === 'error') throw new Error(INTERRUPTED)
            }
            if (data && typeof data === 'object') yield { event, data }
          }
          event = ''
          lines = []
        }
      }
      if (done) break
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted) void cancel()
    reader.releaseLock?.()
  }
}

/** @param {keyof typeof CHAT_EVENTS} mode */
export function useAiStream(mode: keyof typeof CHAT_EVENTS) {
  const events = CHAT_EVENTS[mode]
  /** @type {import('vue').Ref<Array<{role: string, content: string, toolCall?: object, incomplete?: boolean}>>} */
  const messages = ref<Message[]>([])
  const isStreaming = ref(false)
  /** @type {import('vue').Ref<string|null>} */
  const error = ref<string | null>(null)
  /** @type {AbortController|null} */
  let active: AbortController | null = null

  function cancel() {
    active?.abort()
    active = null
    isStreaming.value = false
  }

  async function send(url: string, payload: Api.AgentChat | Api.RecruiterChat, onEvent: EventHandler) {
    if (isStreaming.value || !payload.message?.trim()) return false
    const controller = new AbortController()
    active = controller
    const { signal } = controller
    error.value = null
    isStreaming.value = true

    // 未完成的轮次不能回传为 Agent 上下文；保留可见的部分回答。
    const user = { role: 'user', content: payload.message, incomplete: true }
    const assistant = reactive({ role: 'assistant', content: '', incomplete: true })
    const last = messages.value.at(-1)
    if (last?.incomplete && last.role === 'user' && last.content === payload.message) messages.value.pop()
    messages.value.push(user, assistant)

    let dispatched = false
    try {
      const request = fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
        signal,
      })
      // 通过所有发送守卫并真正调用 fetch 后才计数，输入和快捷建议走同一条路径。
      dispatched = true
      void trackEvent(events.attempt)
      const response = await request
      if (!response.ok || !response.body || signal.aborted) throw new Error(INTERRUPTED)

      for await (const { event, data } of readEvents(response.body, signal)) {
        if (signal.aborted) return false
        if (event === 'done') {
          if (!assistant.content) throw new Error(INTERRUPTED)
          user.incomplete = assistant.incomplete = false
          return true
        }
        if (event === 'error') {
          error.value = typeof data.error === 'string' && data.error.trim() ? data.error : INTERRUPTED
          return false
        }
        if ((event === 'token' || event === 'content') && typeof data.content === 'string') {
          assistant.content += data.content
        } else {
          onEvent(event, data, assistant)
        }
      }
      throw new Error(INTERRUPTED)
    } catch {
      if (!signal.aborted) error.value = INTERRUPTED
      return false
    } finally {
      const idx = messages.value.indexOf(assistant)
      if (!assistant.content && idx !== -1 && messages.value[idx - 1]?.role !== 'tool') {
        messages.value.splice(idx, 1)
      }
      if (active === controller) {
        isStreaming.value = false
        active = null
      }
      // 只记录数值摘要；不上传文本、工具参数、错误原文或会话标识。
      if (dispatched) {
        if (signal.aborted) void trackEvent(events.cancel)
        else if (assistant.incomplete) void trackEvent(events.failure)
        else void trackEvent(events.success, {
          messageLength: payload.message.length,
          ...(mode === 'recruiter' ? { totalMessages: messages.value.length } : {}),
        })
      }
    }
  }

  return { messages, isStreaming, error, send, cancel }
}
