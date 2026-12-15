import type * as Api from '@/types/api'
/**
 * @file AI 招募官 composable
 * @description SSE 连接 + 状态管理 + 画像同步
 */

import { ref, reactive, onUnmounted } from 'vue'
import { useAiStream } from './useAiStream'

/**
 * AI 招募接口基础地址
 * @description 默认留空，使用同源相对路径 `/api/v1/...`，由 Vite 代理（开发）
 *              或 nginx 反代（生产）转发到后端。避免直连后端端口造成跨域，
 *              同时保证请求能携带 httpOnly 认证 Cookie。
 *              若 AI 服务独立部署，可通过 VITE_AI_API_BASE 指定完整地址。
 */
const API_BASE = import.meta.env.VITE_AI_API_BASE || ''

export function useAiRecruiter() {
  /** @type {import('vue').Ref<string|null>} */
  const sessionId = ref<string | null>(null)
  const { messages, isStreaming, error, send, cancel: cancelStream } = useAiStream('recruiter')
  const isConnecting = ref(false)
  const profile = reactive({
    playStyle: [] as string[],
    timeCommit: '',
    shipPref: [] as string[],
    skillLevel: '',
  })
  const turnCount = ref(0)
  /** @type {import('vue').Ref<string[]>} */
  const suggestions = ref<string[]>([])
  /** @type {AbortController|null} */
  let connecting: AbortController | null = null
  /** @type {AbortController|null} */
  let suggesting: AbortController | null = null

  async function initSession() {
    if (sessionId.value || isConnecting.value) return
    error.value = null
    isConnecting.value = true
    const controller = new AbortController()
    connecting = controller
    const timeout = setTimeout(() => controller.abort(), 15000)
    try {
      const res = await fetch(`${API_BASE}/api/v1/ai/recruiter/session`, {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
      })
      if (!res.ok) throw new Error('session unavailable')
      const data: Api.Session = await res.json()
      controller.signal.throwIfAborted()
      if (typeof data?.sessionId !== 'string' || !data.sessionId.trim() || typeof data.welcome !== 'string') {
        throw new Error('invalid session')
      }
      sessionId.value = data.sessionId
      messages.value.push({ role: 'assistant', content: data.welcome })
      void loadSuggestions()
    } catch {
      if (connecting === controller) error.value = '连接失败,请稍后重试'
    } finally {
      clearTimeout(timeout)
      if (connecting === controller) {
        connecting = null
        isConnecting.value = false
      }
    }
  }

  async function sendMessage(text: string) {
    if (!sessionId.value || isStreaming.value) return false
    const payload = { sessionId: sessionId.value, message: text }
    return send(`${API_BASE}/api/v1/ai/recruiter/chat`, payload, (event, data) => {
      if ((event === 'metadata' || event === 'profile') && data.profile) {
        Object.assign(profile, data.profile)
        turnCount.value = data.turnCount || 0
        void loadSuggestions()
      }
    })
  }

  async function loadSuggestions() {
    if (!sessionId.value) return
    suggesting?.abort()
    const controller = new AbortController()
    suggesting = controller
    try {
      const res = await fetch(`${API_BASE}/api/v1/ai/recruiter/suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionId.value }),
        credentials: 'include',
        signal: controller.signal,
      })
      if (!res.ok) return
      const data: Api.Suggestions = await res.json()
      if (!controller.signal.aborted && Array.isArray(data.suggestions)) suggestions.value = data.suggestions
    } catch {
      // 快捷建议不可用不阻塞对话。
    } finally {
      if (suggesting === controller) suggesting = null
    }
  }

  function cancel() {
    connecting?.abort()
    connecting = null
    isConnecting.value = false
    suggesting?.abort()
    suggesting = null
    cancelStream()
  }

  function reset() {
    cancel()
    sessionId.value = null
    messages.value = []
    profile.playStyle = []
    profile.timeCommit = ''
    profile.shipPref = []
    profile.skillLevel = ''
    turnCount.value = 0
    suggestions.value = []
    isStreaming.value = false
    error.value = null
  }

  onUnmounted(() => {
    reset()
  })

  return {
    sessionId,
    messages,
    profile,
    turnCount,
    suggestions,
    isStreaming,
    isConnecting,
    cancel,
    error,
    initSession,
    sendMessage,
    reset,
  }
}
