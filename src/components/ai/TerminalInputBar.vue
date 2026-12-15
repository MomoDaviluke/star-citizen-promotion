<template>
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
</template>

<script setup>
import QuickSuggestions from './QuickSuggestions.vue'
defineProps([
  'isAgentMode', 'activeError', 'activeStreaming', 'chatConnecting', 'onEnter', 'stopReply',
  'handleSend', 'handleSuggestion', 'suggestions'
])
const inputText = defineModel('inputText')
</script>

<style scoped>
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
@media (max-width: 880px), (max-width: 1024px) and (max-height: 500px) {
  .terminal-footer :deep(.quick-suggestions__label),
  .terminal-footer :deep(.suggestion-bubble__prefix) {
    display: none;
  }
  .terminal-footer {
    flex: none;
    background: var(--color-bg-overlay);
  }
  .send-btn,
  .chat-input,
  .terminal-footer :deep(.suggestion-bubble) {
    min-height: 44px;
    min-width: 44px;
    border-radius: 9px;
    letter-spacing: 0;
    font-size: 0.9rem;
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
@container (max-height: 280px) {
  .terminal-footer:has(.chat-input:focus) :deep(.quick-suggestions) {
    display: none;
  }
  .input-area {
    padding-block: 4px;
  }
  .error-bar {
    max-height: 2.5rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chat-input,
  .send-btn {
    transition: none;
  }
}
</style>
