<!--
  @file RecruiterTerminal 全息终端容器
  @description AI 招募官容器组件，组合 HoloAvatar / ChatStream / QuickSuggestions / ProfilePanel + useAiRecruiter
  @note 复用项目全息 HUD 视觉语言（青色配色 + 角标 + 扫描线 + 等宽字体 + 玻璃质感），颜色全部走项目 CSS 变量
-->

<template>
  <Transition name="terminal">
    <dialog
      v-if="isOpen"
      ref="terminal"
      class="recruiter-terminal"
      :class="{ fullscreen: isFullscreen }"
      role="dialog"
      aria-modal="true"
      aria-label="AI 招募官终端"
      @cancel.prevent="close"
    >
      <!-- 四角 HUD 装饰 -->
      <HudCorner position="top-left" size="md" />
      <HudCorner position="top-right" size="md" />
      <HudCorner position="bottom-left" size="md" />
      <HudCorner position="bottom-right" size="md" />
      <!-- 局部扫描线叠加 -->
      <Scanline />

      <TerminalHeader
        :isFullscreen="isFullscreen"
        :isAgentMode="isAgentMode"
        :activeStreaming="activeStreaming"
        :statusText="statusText"
        :toggleFullscreen="toggleFullscreen"
        :close="close"
        :handleModeKey="handleModeKey"
        v-model:mode="mode"
      />

      <div
        id="recruiter-conversation"
        class="terminal-body"
        role="tabpanel"
        :aria-labelledby="'recruiter-' + mode + '-tab'"
      >
        <div class="chat-area">
          <ChatStream :messages="activeMessages" :is-streaming="activeStreaming" />
        </div>
        <aside class="side-panel" v-if="!isAgentMode">
          <ProfilePanel :profile="profile" />
        </aside>
      </div>

      <TerminalInputBar
        :isAgentMode="isAgentMode"
        :activeError="activeError"
        :activeStreaming="activeStreaming"
        :chatConnecting="chatConnecting"
        :onEnter="onEnter"
        :stopReply="stopReply"
        :handleSend="handleSend"
        :handleSuggestion="handleSuggestion"
        :suggestions="suggestions"
        v-model:inputText="inputText"
      />
    </dialog>
  </Transition>
</template>

<script setup>
import ChatStream from './ChatStream.vue'
import ProfilePanel from './ProfilePanel.vue'
import TerminalHeader from '@/components/ai/TerminalHeader.vue'
import TerminalInputBar from '@/components/ai/TerminalInputBar.vue'
import { useViewportSync } from '@/composables/useViewportSync'

import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { prepareJoinProfile } from '@/services/joinProfile'
import { HudCorner, Scanline } from '@/components/hud'
import { useAiRecruiter } from '@/composables/useAiRecruiter'
import { useMcpAgent } from '@/composables/useMcpAgent'
import { trackEvent } from '@/services/analyticsService'

const props = defineProps({
  isOpen: { type: Boolean, default: false },
})

const emit = defineEmits(['close'])

const router = useRouter()
const terminal = ref(null)
const isFullscreen = ref(false)
const inputText = ref('')

/** 对话模式：chat = RAG 会话（recruiter），agent = MCP 工具调用循环 */
const mode = ref('chat')
const isAgentMode = computed(() => mode.value === 'agent')

const {
  sessionId,
  isConnecting,
  cancel,
  messages,
  profile,
  suggestions,
  isStreaming,
  error,
  initSession,
  sendMessage,
} = useAiRecruiter()

const agent = useMcpAgent()

/** 按模式切换到当前激活的会话状态 */
const activeMessages = computed(() => (isAgentMode.value ? agent.messages.value : messages.value))
const activeError = computed(() => (isAgentMode.value ? agent.error.value : error.value))
const activeStreaming = computed(() => (isAgentMode.value ? agent.isStreaming.value : isStreaming.value))

const chatConnecting = computed(() => !isAgentMode.value && isConnecting.value)
const statusText = computed(() => {
  if (activeStreaming.value) return '通讯中...'
  if (chatConnecting.value) return '连接中...'
  return activeError.value ? '通讯异常' : '在线'
})

watch(() => props.isOpen, (open) => {
  if (!open) {
    // 先解除原生模态，父组件才能在 nextTick 把焦点归还到入口。
    terminal.value?.close?.()
    cancel()
    agent.cancel()
  } else if (!sessionId.value) {
    void initSession()
  }
}, { immediate: true })
useViewportSync(terminal)

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})

function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value
}

function close() {
  emit('close')
}

function handleKeydown(e) {
  if (e.key === 'Escape' && props.isOpen && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault()
    close()
  }
}

function handleModeKey(event) {
  if (activeStreaming.value) return
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
  if (!keys.includes(event.key)) return
  event.preventDefault()
  const nextAgent = event.key === 'End' || (event.key !== 'Home' && !isAgentMode.value)
  mode.value = nextAgent ? 'agent' : 'chat'
  event.currentTarget.querySelectorAll('[role="tab"]')[nextAgent ? 1 : 0].focus()
}

function onEnter(event) {
  // 输入法选词的 keyup 往往已结束合成，在 keydown 阶段区分确认和发送。
  if (event.isComposing || event.keyCode === 229 || event.repeat) return
  event.preventDefault()
  void handleSend()
}

function stopReply() {
  if (isAgentMode.value) agent.cancel()
  else cancel()
}

async function handleSend() {
  const text = inputText.value.trim()
  if (!text || activeStreaming.value || chatConnecting.value) return

  if (isAgentMode.value) {
    if (!await agent.sendMessage(text)) return
    inputText.value = ''
    return
  }

  // 建会话失败可直接点发送重试；重连期间允许继续编辑，不发送过时的草稿。
  if (!sessionId.value) {
    await initSession()
    if (!props.isOpen || isAgentMode.value || !sessionId.value || text !== inputText.value.trim()) return
  }
  if (!await sendMessage(text)) return
  inputText.value = ''
}

async function handleSuggestion(text) {
  if (text === '提交申请') {
    // 转化埋点：通过招募官引导进入申请
    trackEvent('recruiter_profile_prefill', { via: 'suggestion' })
    const cancelProfile = prepareJoinProfile(profile)
    try {
      const failure = await router.push('/join')
      if (failure) cancelProfile()
    } catch {
      cancelProfile()
      return
    }
    close()
    return
  }
  await sendMessage(text)
}
</script>

<style scoped src="./RecruiterTerminal.css"></style>
