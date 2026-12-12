import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { vDialogFocus } from '@/views/admin/dialogFocus'

const DialogFixture = {
  directives: { dialogFocus: vDialogFocus },
  data: () => ({ open: false, saving: false }),
  template: `
    <button class="trigger" @click="open = true">打开</button>
    <div v-if="open" v-dialog-focus role="dialog" @keydown.esc="open = false">
      <button class="close" @click="open = false">关闭</button>
      <input class="field">
      <button class="save" :disabled="saving">保存</button>
    </div>
  `
}

describe('后台弹窗焦点', () => {
  it('只在可用控件之间循环，关闭后返回触发按钮', async () => {
    const wrapper = mount(DialogFixture, { attachTo: document.body })
    try {
      const trigger = wrapper.get('.trigger')
      trigger.element.focus()
      await trigger.trigger('click')
      const close = wrapper.get('.close')
      expect(document.activeElement).toBe(close.element)
      await close.trigger('keydown', { key: 'Tab', shiftKey: true })
      expect(document.activeElement).toBe(wrapper.get('.save').element)
      await wrapper.get('.save').trigger('keydown', { key: 'Tab' })
      expect(document.activeElement).toBe(close.element)
      await wrapper.setData({ saving: true })
      await close.trigger('keydown', { key: 'Tab', shiftKey: true })
      expect(document.activeElement).toBe(wrapper.get('.field').element)
      await wrapper.get('.field').trigger('keydown', { key: 'Escape' })
      expect(document.activeElement).toBe(trigger.element)
    } finally {
      wrapper.unmount()
    }
  })
})
