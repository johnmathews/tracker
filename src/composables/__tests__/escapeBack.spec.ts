import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { escapeGoesBack, useEscapeBack } from '@/composables/escapeBack'

/** Esc on a page opened from the week does what the page's Back does (K323). */

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

const on = ref(true)

/**
 * A page with its Back (`data-page-back`), a field and a button, and what Back did. Back reads
 * which field had focus, as a press on it would find focus gone from the field.
 */
function mountPage(): {
  back: ReturnType<typeof vi.fn<(focused: Element | null) => void>>
  field: HTMLInputElement
  blurred: ReturnType<typeof vi.fn<() => void>>
} {
  const back = vi.fn<(focused: Element | null) => void>()
  const blurred = vi.fn<() => void>()
  on.value = true
  wrapper = mount(
    defineComponent({
      setup() {
        useEscapeBack(() => on.value)
        return () =>
          h('div', [
            h(
              'a',
              {
                href: '#/',
                'data-page-back': '',
                'data-testid': 'back',
                onClick: (ev: MouseEvent) => {
                  ev.preventDefault()
                  back(document.activeElement)
                },
              },
              'Back to the week',
            ),
            h('input', { 'data-testid': 'field', onBlur: blurred }),
          ])
      },
    }),
    { attachTo: document.body },
  )
  return { back, field: wrapper.get<HTMLInputElement>('[data-testid="field"]').element, blurred }
}

function escape(target: EventTarget = document.body, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
    ...init,
  })
  target.dispatchEvent(event)
  return event
}

describe('Esc on a page opened from the week (K323)', () => {
  it('presses the page’s Back, and takes the key', () => {
    const { back } = mountPage()
    const event = escape()
    expect(back).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
  })

  it('goes back from a field too, which loses focus first so it saves as a press away would', () => {
    const { back, field, blurred } = mountPage()
    field.focus()
    escape(field)
    expect(blurred).toHaveBeenCalledOnce()
    expect(back).toHaveBeenCalledWith(document.body)
  })

  it('does nothing while the page is not one opened from the week', () => {
    const { back } = mountPage()
    on.value = false
    const event = escape()
    expect(back).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('leaves an Esc that something on the page took first', () => {
    const { back, field } = mountPage()
    field.addEventListener('keydown', (ev) => ev.preventDefault())
    escape(field)
    expect(back).not.toHaveBeenCalled()
  })

  it.each([
    ['a dialog', 'dialog'],
    ['a confirm', 'alertdialog'],
    ['a menu', 'menu'],
    ['a list of options', 'listbox'],
  ])('leaves Esc to %s that is open', (_, role) => {
    const { back } = mountPage()
    const overlay = document.createElement('div')
    overlay.setAttribute('role', role)
    document.body.append(overlay)
    escape()
    expect(back).not.toHaveBeenCalled()
    overlay.remove()
    escape()
    expect(back).toHaveBeenCalledOnce()
  })

  it('leaves Esc to an open popover', () => {
    const { back } = mountPage()
    const popover = document.createElement('div')
    popover.setAttribute('data-slot', 'popover-content')
    document.body.append(popover)
    escape()
    expect(back).not.toHaveBeenCalled()
  })

  it('goes back with a tooltip showing, which goes with the page', () => {
    const { back } = mountPage()
    const tip = document.createElement('div')
    tip.setAttribute('role', 'tooltip')
    document.body.append(tip)
    escape()
    expect(back).toHaveBeenCalledOnce()
  })

  it('leaves a held key, a key with a modifier and a key mid-composition alone', () => {
    const { back } = mountPage()
    escape(document.body, { repeat: true })
    escape(document.body, { ctrlKey: true })
    escape(document.body, { metaKey: true })
    escape(document.body, { altKey: true })
    escape(document.body, { shiftKey: true })
    escape(document.body, { isComposing: true })
    expect(back).not.toHaveBeenCalled()
  })

  it('does nothing on a page with no Back', () => {
    const { back } = mountPage()
    document.querySelector('[data-page-back]')!.removeAttribute('data-page-back')
    const event = escape()
    expect(back).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('stops listening once the app unmounts', () => {
    const { back } = mountPage()
    const link = document.querySelector('[data-page-back]')!
    wrapper!.unmount()
    wrapper = undefined
    document.body.append(link)
    escape()
    expect(back).not.toHaveBeenCalled()
  })
})

describe('escapeGoesBack', () => {
  it('is Escape alone', () => {
    const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init)
    expect(escapeGoesBack(key({ key: 'Escape' }))).toBe(true)
    expect(escapeGoesBack(key({ key: 'b' }))).toBe(false)
    expect(escapeGoesBack(key({ key: 'Escape', shiftKey: true }))).toBe(false)
  })
})
