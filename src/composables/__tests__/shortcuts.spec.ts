import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { closeDialog, dialogForKey, useShortcuts } from '@/composables/shortcuts'
import { ringHeld } from '@/composables/focusRing'
import { sidebarOpen } from '@/composables/sidebar'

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

describe('the focus ring after a shortcut (K409)', () => {
  it('is held once one runs, not for a key that does nothing or a shortcut that declines', () => {
    const { run } = mountPage(vi.fn<() => boolean | void>(() => false))
    key('Tab')
    key('x')
    key('e')
    expect(ringHeld.value).toBe(false)
    run.mockImplementation(() => {})
    key('e')
    expect(ringHeld.value).toBe(true)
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

describe('the dialog a letter acts on (K395)', () => {
  afterEach(() => {
    sidebarOpen.value = false
  })
  function add(html: string): HTMLElement {
    document.body.insertAdjacentHTML('beforeend', html)
    return document.body.lastElementChild as HTMLElement
  }
  const DIALOG = '<div role="dialog"><button data-dialog-close>×</button><input /></div>'
  /** What a key pressed on `target` finds. */
  function found(target: EventTarget = document.body, init: KeyboardEventInit = {}) {
    let dialog: HTMLElement | null = null
    const listen = (e: KeyboardEvent) => (dialog = dialogForKey(e))
    window.addEventListener('keydown', listen, { once: true })
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', bubbles: true, ...init }))
    return dialog as HTMLElement | null
  }

  it('is the open one, and none with no dialog, a modifier or a held key', () => {
    expect(found()).toBeNull()
    const dialog = add(DIALOG)
    expect(found()).toBe(dialog)
    for (const init of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { repeat: true }])
      expect(found(document.body, init)).toBeNull()
    dialog.dataset.state = 'closed'
    expect(found()).toBeNull()
  })

  it('is the one on top: the one with the focus, else one nothing hides', () => {
    const top = add('<div role="alertdialog"><button data-dialog-close>×</button></div>')
    const under = add(DIALOG)
    top.querySelector('button')!.focus()
    expect(found()).toBe(top)
    top.querySelector('button')!.blur()
    under.setAttribute('aria-hidden', 'true')
    expect(found()).toBe(top)
  })

  it('is none while typing, but a number field takes no letters', () => {
    const dialog = add(DIALOG)
    const field = dialog.querySelector('input')!
    expect(found(field)).toBeNull()
    field.setAttribute('role', 'spinbutton')
    expect(found(field)).toBe(dialog)
  })

  it('is none under an open menu or popover, or with the sidebar open', () => {
    const dialog = add(DIALOG)
    for (const html of [
      '<div role="menu"></div>',
      '<div role="dialog" data-slot="popover-content"></div>',
    ]) {
      const over = add(html)
      expect(found()).toBeNull()
      over.remove()
    }
    sidebarOpen.value = true
    expect(found()).toBeNull()
    sidebarOpen.value = false
    expect(found()).toBe(dialog)
    // The sidebar on its way out is not one.
    dialog.dataset.slot = 'sidebar'
    expect(found()).toBeNull()
  })

  it('closes by its own ×, once the number being typed is taken', () => {
    const dialog = add(DIALOG)
    const done: string[] = []
    const field = dialog.querySelector('input')!
    field.addEventListener('blur', () => done.push('blur'))
    dialog.querySelector('button')!.addEventListener('click', () => done.push('close'))
    field.focus()
    expect(closeDialog(dialog)).toBe(true)
    expect(done).toEqual(['blur', 'close'])
  })

  it('closes a dialog with no × as Escape does (K404), after the number is taken', () => {
    const dialog = add('<div role="dialog"><input></div>')
    const done: string[] = []
    const field = dialog.querySelector('input')!
    field.addEventListener('blur', () => done.push('blur'))
    // A field's own Escape (the name's, Group's) never hears it: it goes to the document.
    field.addEventListener('keydown', () => done.push('field'))
    const onKey = (e: KeyboardEvent) => done.push(e.key)
    document.addEventListener('keydown', onKey)
    field.focus()
    expect(closeDialog(dialog)).toBe(true)
    document.removeEventListener('keydown', onKey)
    expect(done).toEqual(['blur', 'Escape'])
    expect(closeDialog(add('<div role="menu"></div>'))).toBe(false)
  })
})
