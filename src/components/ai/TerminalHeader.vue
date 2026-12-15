<template>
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
</template>

<script setup>
import HoloAvatar from './HoloAvatar.vue'
defineProps([
  'isFullscreen', 'isAgentMode', 'activeStreaming', 'statusText', 'toggleFullscreen', 'close',
  'handleModeKey'
])
const mode = defineModel('mode')
</script>

<style scoped src="./TerminalHeader.css"></style>
