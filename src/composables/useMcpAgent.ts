/**
 * @file MCP Agent composable
 * @description 调用 /api/v1/ai/agent/chat SSE 端点（Agent 工具调用循环），
 *              解析 token / tool_call / metadata / done / error 五类事件，
 *              维护含工具轨迹（role:'tool'）的消息流。
 *              与 useAiRecruiter 的区别：
 *              - 无服务端会话（Agent 端点无状态，history 由前端组装回传）
 *              - 消息模型多出 tool 角色（渲染工具调用气泡）
 * @module composables/useMcpAgent
 */

import { ref, onUnmounted } from 'vue'
import { useAiStream } from './useAiStream'

/** 与 useAiRecruiter 一致的 API 基址策略（同源相对路径 + Vite 代理） */
const API_BASE = import.meta.env.VITE_AI_API_BASE || ''

/** 回传后端的 history 上限（与后端路由白名单裁剪一致） */
const HISTORY_LIMIT = 12

export function useMcpAgent() {
  const { messages, isStreaming, error, send, cancel } = useAiStream('agent')
  const toolCallCount = ref(0)

  function reset() {
    cancel()
    messages.value = []
    error.value = null
    toolCallCount.value = 0
  }

  async function sendMessage(text: string) {
    const history = messages.value
      .filter((m) => !m.incomplete && (m.role === 'user' || m.role === 'assistant'))
      .slice(-HISTORY_LIMIT)
      .map((m) => ({ role: m.role, content: m.content }))

    return send(`${API_BASE}/api/v1/ai/agent/chat`, { message: text, history }, (event, data, assistant) => {
      if (event === 'tool_call' && typeof data.name === 'string') {
        const idx = messages.value.indexOf(assistant)
        if (idx !== -1) messages.value.splice(idx, 0, { role: 'tool', content: '', toolCall: data })
      } else if (event === 'metadata' && Array.isArray(data.toolCalls)) {
        toolCallCount.value = data.toolCalls.length
      }
    })
  }

  onUnmounted(reset)
  return { messages, isStreaming, error, toolCallCount, sendMessage, cancel, reset }
}
