import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { useShortcuts } from '@/composables/shortcuts'

/** The focus a pointer press left, and a shortcut after it (K283). */

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

/** A page with a button and the E shortcut, and what E did. */
function mountPage(run = vi.fn<() => boolean | void>()): {
  button: HTMLButtonElement
  run: typeof run
} {
  wrapper = mount(
    defineComponent({
      setup() {
        useShortcuts(() => ({ e: run }))
        return () => h('button', { type: 'button', 'data-testid': 'box' }, 'Box')
      },
    }),
    { attachTo: document.body },
  )
  return { button: wrapper.get<HTMLButtonElement>('[data-testid="box"]').element, run }
}

const key = (k: string, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

describe('a shortcut after a pointer press (K283)', () => {
  it('takes focus off what the press focused, so no ring comes up on it', () => {
    const { button, run } = mountPage()
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    button.focus()
    expect(document.activeElement).toBe(button)
    key('e', button)
    expect(run).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves focus the keyboard moved where it is', () => {
    const { button, run } = mountPage()
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    key('Tab')
    button.focus()
    key('e', button)
    expect(run).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(button)
  })

  it('leaves the focus alone when no shortcut runs, or the shortcut declines', () => {
    const { button } = mountPage(vi.fn<() => boolean | void>(() => false))
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    button.focus()
    key('x', button)
    key('e', button)
    expect(document.activeElement).toBe(button)
  })
})

describe('a shortcut while an overlay is open (K91)', () => {
  it('runs while a closed sidebar is still sliding out', () => {
    const { run } = mountPage()
    const sidebar = document.createElement('div')
    sidebar.setAttribute('role', 'dialog')
    sidebar.dataset.slot = 'sidebar'
    sidebar.dataset.state = 'open'
    document.body.append(sidebar)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', cancelable: true }))
    expect(run).not.toHaveBeenCalled()
    sidebar.dataset.state = 'closed'
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', cancelable: true }))
    expect(run).toHaveBeenCalledOnce()
  })

  for (const role of ['dialog', 'alertdialog', 'menu'])
    it(`leaves the key to an open ${role}: Esc closes it, and only it (K369)`, () => {
      const { run } = mountPage()
      const overlay = document.createElement('div')
      overlay.setAttribute('role', role)
      document.body.append(overlay)
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', cancelable: true }))
      expect(run).not.toHaveBeenCalled()
      overlay.remove()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', cancelable: true }))
      expect(run).toHaveBeenCalledOnce()
    })
})
