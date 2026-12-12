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

      <div class="terminal-header">
        <HoloAvatar :is-active="!activeStreaming" />
        <div class="header-info">
          <div class="header-title"><span>// </span>AI 指挥官<span v-if="isAgentMode"> · AGENT</span></div>
          <div class="header-status">
            <span
              class="header-status__dot"
              :class="{ online: !activeStreaming, streaming: activeStreaming }"
              aria-hidden="true"
            ></span>
            <span class="header-status__text">{{ statusText }}</span>
          </div>
        </div>
        <!-- 模式切换：对话（RAG 会话）/ Agent（MCP 工具调用） -->
        <div class="mode-switch" role="tablist" aria-label="对话模式切换" @keydown="handleModeKey">
          <button
            class="mode-switch__btn"
            role="tab"
            :class="{ 'mode-switch__btn--active': mode === 'chat' }"
            id="recruiter-chat-tab"
            aria-controls="recruiter-conversation"
            :tabindex="mode === 'chat' ? 0 : -1"
            :aria-selected="mode === 'chat'"
            :disabled="activeStreaming"
            @click="mode = 'chat'"
          >
            对话
          </button>
          <button
            class="mode-switch__btn"
            role="tab"
            :class="{ 'mode-switch__btn--active': mode === 'agent' }"
            id="recruiter-agent-tab"
            aria-controls="recruiter-conversation"
            :tabindex="mode === 'agent' ? 0 : -1"
            :aria-selected="mode === 'agent'"
            :disabled="activeStreaming"
            @click="mode = 'agent'"
          >
            AGENT
          </button>
        </div>
        <div class="header-actions">
          <button
            class="action-btn"
            @click="toggleFullscreen"
            :title="isFullscreen ? '退出全屏' : '全屏'"
            :aria-label="isFullscreen ? '退出全屏' : '全屏'"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" aria-hidden="true">
              <path :d="isFullscreen
                ? 'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6'
                : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'" />
            </svg>
          </button>
          <button
            class="action-btn"
            @click="close"
            title="关闭"
            aria-label="关闭终端"
          >
            ×
          </button>
        </div>
      </div>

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

      <div class="terminal-footer">
        <QuickSuggestions
          v-if="!isAgentMode"
          :suggestions="suggestions"
          :disabled="activeStreaming"
          @select="handleSuggestion"
        />
        <div class="input-area">
          <input
            v-model="inputText"
            type="text"
            class="chat-input"
            :placeholder="isAgentMode ? '询问 Agent 舰队信息' : '输入消息…'"
            aria-label="输入消息给 AI 指挥官"
            :disabled="activeStreaming"
            maxlength="500"
            enterkeyhint="send"
            @keydown.enter="onEnter"
          />
          <button
            class="send-btn"
            :disabled="!activeStreaming && (chatConnecting || !inputText.trim())"
            @click="activeStreaming ? stopReply() : handleSend()"
          >
            {{ activeStreaming ? '停止' : '发送' }}
          </button>
        </div>
        <div
          v-if="activeError"
          class="error-bar"
          role="alert"
          aria-live="assertive"
        >
          <span class="error-bar__prefix" aria-hidden="true">!</span>
          <span class="error-bar__text">{{ activeError }}</span>
        </div>
      </div>
    </dialog>
  </Transition>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { prepareJoinProfile } from '@/services/joinProfile'
import HoloAvatar from './HoloAvatar.vue'
import ChatStream from './ChatStream.vue'
import QuickSuggestions from './QuickSuggestions.vue'
import ProfilePanel from './ProfilePanel.vue'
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

// 原生模态负责隔离背景与焦点。不要自动聚焦输入框，否则打开就会弹出软键盘。
watch(terminal, (panel, _, onCleanup) => {
  if (!panel) return
  panel.showModal?.()
  const viewport = window.visualViewport
  if (!viewport) return
  // 软键盘可能仅缩小 visualViewport，布局视口及 100dvh 保持不变。
  function syncViewport() {
    if (viewport.scale !== 1) return
    const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
    panel.style.setProperty('--visible-height', viewport.height + 'px')
    panel.style.setProperty('--keyboard-gap', bottom + 'px')
  }
  syncViewport()
  viewport.addEventListener('resize', syncViewport)
  viewport.addEventListener('scroll', syncViewport)
  onCleanup(() => {
    viewport.removeEventListener('resize', syncViewport)
    viewport.removeEventListener('scroll', syncViewport)
  })
})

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

<style scoped>
/* ============================================================
 * 容器 —— 全息玻璃质感浮层（青色边框 + 角标 + 扫描线 + 玻璃模糊）
 * ============================================================ */
.recruiter-terminal {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0;
  max-width: none;
  max-height: none;
  color: inherit;
  right: 1.5rem;
  bottom: 1.5rem;
  width: min(440px, calc(100vw - 3rem));
  height: min(620px, calc(100vh - 3rem));
  z-index: var(--z-modal);
  display: flex;
  flex-direction: column;
  background: var(--color-bg-overlay);
  border: 1px solid var(--color-border-accent);
  border-radius: var(--radius-md);
  backdrop-filter: blur(var(--blur-header));
  -webkit-backdrop-filter: blur(var(--blur-header));
  box-shadow: var(--shadow-accent), 0 8px 40px rgba(0, 0, 0, 0.6);
  overflow: hidden;
  transition:
    width var(--motion-duration-slow) var(--motion-ease-out),
    height var(--motion-duration-slow) var(--motion-ease-out),
    right var(--motion-duration-slow) var(--motion-ease-out),
    bottom var(--motion-duration-slow) var(--motion-ease-out),
    border-radius var(--motion-duration-slow) var(--motion-ease-out);
}

.recruiter-terminal::backdrop {
  background: transparent;
}

/* 全屏态：覆盖视口 */
.recruiter-terminal.fullscreen {
  right: 0;
  bottom: 0;
  width: 100vw;
  height: 100vh;
  border-radius: 0;
  border-color: var(--color-border-accent);
}

/* ============================================================
 * 顶部 Header —— 等宽字体 HUD 风格（标题 + 状态指示 + 操作按钮）
 * ============================================================ */
.terminal-header {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.625rem 0.875rem;
  background: rgba(5, 5, 8, 0.6);
  border-bottom: 1px solid var(--color-hud-line);
}

.header-info {
  flex: 1;
  min-width: 0;
}

.header-title {
  font-family: var(--font-data);
  font-size: var(--text-sm);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-text-accent);
  text-shadow: 0 0 8px rgba(var(--raw-cyan-rgb), 0.3);
}

.header-status {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.2rem;
  font-family: var(--font-data);
  font-size: var(--text-xs);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--color-text-label);
}

.header-status__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transition: background var(--motion-duration-normal) var(--motion-ease-out),
              box-shadow var(--motion-duration-normal) var(--motion-ease-out);
}

/* 在线：青色脉冲 */
.header-status__dot.online {
  background: var(--color-accent);
  box-shadow: 0 0 8px var(--color-accent);
  animation: status-pulse 2s var(--motion-ease-in-out) infinite;
}

/* 通讯中：琥珀色更快脉冲 */
.header-status__dot.streaming {
  background: var(--color-highlight);
  box-shadow: 0 0 8px var(--color-highlight);
  animation: status-pulse 1s var(--motion-ease-in-out) infinite;
}

.header-status__text {
  opacity: 0.85;
}

.header-actions {
  display: flex;
  gap: 0.375rem;
  flex-shrink: 0;
}

/* ============================================================
 * 模式切换（对话 / AGENT）—— HUD 分段按钮
 * ============================================================ */
.mode-switch {
  display: inline-flex;
  flex-shrink: 0;
  border: 1px solid var(--color-border-accent);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.mode-switch__btn {
  padding: 0.25rem 0.625rem;
  background: transparent;
  border: none;
  color: var(--color-text-label);
  font-family: var(--font-data);
  font-size: var(--text-xs);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    background var(--motion-duration-fast) var(--motion-ease-out),
    color var(--motion-duration-fast) var(--motion-ease-out),
    box-shadow var(--motion-duration-fast) var(--motion-ease-out);
}

.mode-switch__btn + .mode-switch__btn {
  border-left: 1px solid var(--color-border-accent);
}

.mode-switch__btn--active {
  background: var(--color-accent-muted);
  color: var(--color-accent-bright);
  box-shadow: inset 0 0 12px rgba(var(--raw-cyan-rgb), 0.15);
}

.mode-switch__btn:not(.mode-switch__btn--active):hover:not(:disabled) {
  color: var(--color-text-accent);
}

.mode-switch__btn:focus-visible {
  outline: 1px solid var(--color-accent-bright);
  outline-offset: -1px;
}

.mode-switch__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* HUD 风格操作按钮：透明背景 + 青色边框 + hover 光晕 */
.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: transparent;
  border: 1px solid var(--color-border-accent);
  border-radius: var(--radius-sm);
  color: var(--color-text-accent);
  font-family: var(--font-data);
  font-size: var(--text-md);
  line-height: 1;
  cursor: pointer;
  transition:
    background var(--motion-duration-fast) var(--motion-ease-out),
    border-color var(--motion-duration-fast) var(--motion-ease-out),
    box-shadow var(--motion-duration-fast) var(--motion-ease-out),
    color var(--motion-duration-fast) var(--motion-ease-out);
}

.action-btn:hover {
  background: var(--color-accent-muted);
  border-color: var(--color-accent);
  color: var(--color-accent-bright);
  box-shadow: var(--shadow-accent);
}

.action-btn:focus-visible {
  outline: 1px solid var(--color-accent-bright);
  outline-offset: 2px;
}

.action-btn:active {
  transform: translateY(1px);
}

/* ============================================================
 * 主体 —— 左侧聊天流 + 右侧画像面板
 * ============================================================ */
.terminal-body {
  flex: 1;
  display: flex;
  min-height: 0;
}

.chat-area {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.side-panel {
  flex-shrink: 0;
  width: 220px;
  border-left: 1px solid var(--color-hud-line);
  overflow-y: auto;
}

/* ============================================================
 * 底部 Footer —— 快捷建议 + 输入框 + 错误条
 * ============================================================ */
.terminal-footer {
  position: relative;
  z-index: 1;
  border-top: 1px solid var(--color-hud-line);
  background: rgba(5, 5, 8, 0.6);
}

.input-area {
  display: flex;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
}

/* HUD 终端输入框：等宽字体 + 青色光晕 focus */
.chat-input {
  flex: 1;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  background: var(--color-bg-deep);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  color: var(--color-text-body);
  font-family: var(--font-data);
  font-size: var(--text-sm);
  letter-spacing: 0.02em;
  transition:
    border-color var(--motion-duration-fast) var(--motion-ease-out),
    box-shadow var(--motion-duration-fast) var(--motion-ease-out);
}

.chat-input::placeholder {
  color: var(--color-text-dim);
  font-family: var(--font-data);
  opacity: 0.7;
}

.chat-input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: 0 0 0 1px var(--color-accent), 0 0 12px rgba(var(--raw-cyan-rgb), 0.2);
}

.chat-input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* HUD 发送按钮：青色边框 + hover 光晕填充 */
.send-btn {
  flex-shrink: 0;
  padding: 0.5rem 1.1rem;
  background: transparent;
  border: 1px solid var(--color-border-accent);
  border-radius: var(--radius-sm);
  color: var(--color-text-accent);
  font-family: var(--font-data);
  font-size: var(--text-sm);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    background var(--motion-duration-fast) var(--motion-ease-out),
    border-color var(--motion-duration-fast) var(--motion-ease-out),
    box-shadow var(--motion-duration-fast) var(--motion-ease-out),
    color var(--motion-duration-fast) var(--motion-ease-out);
}

.send-btn:hover:not(:disabled) {
  background: var(--color-accent-muted);
  border-color: var(--color-accent);
  color: var(--color-accent-bright);
  box-shadow: var(--shadow-accent);
}

.send-btn:focus-visible {
  outline: 1px solid var(--color-accent-bright);
  outline-offset: 2px;
}

.send-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.send-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 错误条：红色 HUD 警告条 */
.error-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: rgba(var(--raw-amber-rgb), 0.1);
  border-top: 1px solid var(--color-border-amber);
  color: var(--color-text-highlight);
  font-family: var(--font-data);
  font-size: var(--text-xs);
  letter-spacing: 0.08em;
}

.error-bar__prefix {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 1px solid var(--color-highlight);
  border-radius: 50%;
  font-weight: 700;
  font-size: 0.7rem;
  flex-shrink: 0;
}

.error-bar__text {
  flex: 1;
}

/* ============================================================
 * 开合过渡动画（Vue <Transition>）
 * ============================================================ */
.terminal-enter-active,
.terminal-leave-active {
  transition:
    opacity var(--motion-duration-normal) var(--motion-ease-out),
    transform var(--motion-duration-normal) var(--motion-ease-out);
}

.terminal-leave-active {
  pointer-events: none;
}

.terminal-enter-from,
.terminal-leave-to {
  opacity: 0;
  transform: scale(0.96) translateY(8px);
}

/* 状态点脉冲 */
@keyframes status-pulse {
  0%, 100% { opacity: 0.6; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.2); }
}

/* 触屏：给对话留出空间，收起装饰。建议栏仅在自身横向滚动。 */
@media (max-width: 880px), (max-width: 1024px) and (max-height: 500px) {
  :global(html:has(.recruiter-terminal[open])) {
    overflow: hidden;
  }
  .recruiter-terminal {
    container-type: size;
    --edge: 8px;
    --color-bg-deep: #060f1a;
    --color-bg-overlay: #0b1928;
    --color-accent: #77edff;
    --color-accent-bright: var(--color-accent);
    --color-text-accent: var(--color-accent);
    --color-text-body: #eaf7ff;
    --color-text-label: #b3c7d9;
    --color-text-dim: #a1b7cd;
    --color-border-accent: #365467;
    --color-border-subtle: #284254;
    --color-highlight: #ffbc69;
    --color-text-highlight: var(--color-highlight);
    --color-hud-line: var(--color-border-subtle);
    --font-data: var(--exp-sans);
    border-radius: 16px;
    transition: none;
    box-shadow: 0 12px 48px rgb(0 0 0 / 40%);
  }
  [data-theme='light'] .recruiter-terminal {
    --color-bg-deep: #eef6fa;
    --color-bg-overlay: #fff;
    --color-accent: #07546e;
    --color-text-body: #142a37;
    --color-text-label: #375565;
    --color-text-dim: #466075;
    --color-border-accent: #9ab5c7;
    --color-border-subtle: #b8cfd9;
    --color-highlight: #9a5100;
  }
  .recruiter-terminal::backdrop {
    background: rgb(2 8 16 / 64%);
  }
  .recruiter-terminal.fullscreen {
    --edge: 0px;
    --panel-size: 100%;
  }
  .recruiter-terminal,
  .recruiter-terminal.fullscreen {
    inset: auto 0 calc(var(--keyboard-gap, 0px) + var(--edge));
    margin-inline: auto;
    width: min(var(--panel-size, 46rem), calc(100% - 2 * var(--edge)));
    height: min(var(--panel-size, 46rem), calc(var(--visible-height, 100dvh) - 2 * var(--edge)));
    padding: env(safe-area-inset-top) env(safe-area-inset-right)
      env(safe-area-inset-bottom) env(safe-area-inset-left);
  }
  .recruiter-terminal > :deep(.hud-corner),
  .recruiter-terminal > :deep(.scanline),
  .terminal-header :deep(.holo-avatar),
  .terminal-body :deep(.chat-stream__header),
  .terminal-footer :deep(.quick-suggestions__label),
  .terminal-footer :deep(.suggestion-bubble__prefix) {
    display: none;
  }
  .terminal-header,
  .terminal-footer {
    flex: none;
    background: var(--color-bg-overlay);
  }
  .terminal-header {
    padding: 8px 10px;
    gap: 8px;
  }
  .header-title {
    font: 650 0.95rem/1.35 var(--exp-sans);
    color: var(--color-text-body);
    text-shadow: none;
    letter-spacing: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .header-status {
    letter-spacing: 0;
    margin-top: 2px;
    line-height: 1.25;
  }
  .mode-switch__btn,
  .action-btn,
  .send-btn,
  .chat-input,
  .terminal-footer :deep(.suggestion-bubble) {
    min-height: 44px;
    min-width: 44px;
    border-radius: 9px;
    letter-spacing: 0;
    font-size: 0.9rem;
  }
  .mode-switch {
    border-radius: 9px;
  }
  .mode-switch__btn {
    border-radius: 0;
    padding-inline: 0.625rem;
    font-size: 0.8rem;
  }
  .mode-switch__btn--active {
    color: var(--color-bg-deep);
    background: var(--color-accent);
    font-weight: 650;
  }
  .header-actions {
    gap: 4px;
  }
  .action-btn {
    font-size: 1.4rem;
    color: var(--color-text-body);
    border-color: transparent;
  }
  .action-btn:last-child {
    border-color: var(--color-border-accent);
  }
  .terminal-body :deep(.chat-stream) {
    overscroll-behavior: contain;
    border: 0;
  }
  .terminal-body :deep(.chat-message__content) {
    font-size: 1rem;
    overflow-wrap: anywhere;
  }
  .terminal-footer :deep(.quick-suggestions) {
    flex-wrap: nowrap;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    background: transparent;
    padding: 8px 10px 4px;
    border: 0;
  }
  .terminal-footer :deep(.suggestion-bubble) {
    flex: none;
    max-width: 75vw;
    overflow-wrap: anywhere;
    padding-inline: 0.9rem;
    border-radius: 22px;
  }
  .input-area {
    padding: 6px 10px 10px;
  }
  .chat-input {
    font-size: 1rem;
  }
  .chat-input::placeholder {
    opacity: 1;
  }
  .send-btn:not(:disabled) {
    color: var(--color-bg-deep);
    background: var(--color-accent);
    font-weight: 650;
  }
  .chat-input:disabled + .send-btn {
    background: var(--color-highlight);
  }
  .error-bar {
    max-height: 4.5rem;
    overflow: auto;
    overflow-wrap: anywhere;
  }
}

/* 极短横屏输入时留住消息和发送区，键盘收起后恢复建议按钮。 */
@container (max-height: 280px) {
  .terminal-footer:has(.chat-input:focus) :deep(.quick-suggestions) {
    display: none;
  }
  .terminal-header,
  .input-area {
    padding-block: 4px;
  }
  .error-bar {
    max-height: 2.5rem;
  }
}

@media (max-width: 640px) {
  .header-title span,
  .side-panel {
    display: none;
  }
}

@media (max-width: 360px) {
  .terminal-header {
    gap: 4px;
    padding-inline: 6px;
  }
  .mode-switch__btn {
    padding-inline: 6px;
  }
}

/* ============================================================
 * 尊重减少动效偏好
 * ============================================================ */
@media (prefers-reduced-motion: reduce) {
  .recruiter-terminal,
  .recruiter-terminal.fullscreen {
    transition: none;
  }
  .terminal-enter-active,
  .terminal-leave-active {
    transition: opacity 0.01ms linear;
  }
  .terminal-enter-from,
  .terminal-leave-to {
    transform: none;
  }
  .header-status__dot.online,
  .header-status__dot.streaming {
    animation: none;
  }
  .action-btn,
  .chat-input,
  .send-btn,
  .mode-switch__btn {
    transition: none;
  }
}
</style>
