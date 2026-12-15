import { watch, type Ref } from 'vue'

export function useViewportSync(terminal: Ref<HTMLDialogElement | null>) {
  // 原生模态负责隔离背景与焦点。不要自动聚焦输入框，否则打开就会弹出软键盘。
  watch(terminal, (panel, _, onCleanup) => {
    if (!panel) return
    panel.showModal?.()
    const viewport = window.visualViewport
    if (!viewport) return
    // 软键盘可能仅缩小 visualViewport，布局视口及 100dvh 保持不变。
    const syncViewport = () => {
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
}
