/** 后台弹窗按 v-if 挂载；焦点留在当前弹窗，关闭后回到触发处。 */
const previousFocus = new WeakMap()
const controls = ':is(button, input, select, textarea, a[href]):not(:disabled)'

function cycleTab(event) {
  if (event.key !== 'Tab') return
  // 保存时按钮可能禁用，每次按键按当前可用控件重算首尾。
  const items = event.currentTarget.querySelectorAll(controls)
  const first = items[0]
  const last = items[items.length - 1]
  if (event.shiftKey && event.target === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && event.target === last) {
    event.preventDefault()
    first.focus()
  }
}

export const vDialogFocus = {
  mounted(el) {
    previousFocus.set(el, document.activeElement)
    el.addEventListener('keydown', cycleTab)
    el.querySelector(controls)?.focus({ preventScroll: true })
  },
  unmounted(el) {
    el.removeEventListener('keydown', cycleTab)
    const trigger = previousFocus.get(el)
    if (trigger?.isConnected) trigger.focus({ preventScroll: true })
    previousFocus.delete(el)
  }
}
