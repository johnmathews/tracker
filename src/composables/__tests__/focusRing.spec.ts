import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { holdRing, ringHeld, showsRing, watchRing } from '@/composables/focusRing'

/** The focus ring, held back by a shortcut until a key moves focus (K409). */

const html = document.documentElement
const key = (k: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...init }))
function add(markup: string): HTMLElement {
  document.body.insertAdjacentHTML('beforeend', markup)
  return document.body.lastElementChild as HTMLElement
}

beforeEach(() => {
  watchRing()
  key('Tab')
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('the focus ring after a shortcut', () => {
  it('is held, and says so on <html>, until Tab or an arrow', () => {
    for (const k of ['Tab', 'ArrowDown', 'Home']) {
      holdRing()
      expect(ringHeld.value).toBe(true)
      expect(html.hasAttribute('data-ring-held')).toBe(true)
      key(k)
      expect(ringHeld.value).toBe(false)
      expect(html.hasAttribute('data-ring-held')).toBe(false)
    }
  })

  it('stays held through keys that move no focus', () => {
    holdRing()
    for (const k of ['Enter', ' ', 'Escape', 'Shift', 'e']) key(k)
    key('ArrowLeft', document.body, { metaKey: true })
    const field = add('<input />')
    key('ArrowLeft', field)
    expect(ringHeld.value).toBe(true)
    key('Tab', field)
    expect(ringHeld.value).toBe(false)
  })

  it('is held again once the dialog Tab brought it back in has closed', () => {
    const menu = add('<button>Menu</button>')
    const dialog = add('<div role="dialog"><button>One</button><button>Two</button></div>')
    const [one, two] = dialog.querySelectorAll('button')
    holdRing()
    key('Tab', one)
    two!.focus()
    expect(ringHeld.value).toBe(false)
    // Another dialog over it: still moving by the keyboard.
    const over = add('<div role="alertdialog"><button>Cancel</button></div>')
    over.querySelector('button')!.focus()
    expect(ringHeld.value).toBe(false)
    dialog.dataset.state = 'closed'
    menu.focus()
    expect(ringHeld.value).toBe(true)
  })

  it('comes back for good outside a dialog', () => {
    const menu = add('<button>Menu</button>')
    holdRing()
    key('Tab')
    menu.focus()
    expect(ringHeld.value).toBe(false)
  })

  it('shows on what the browser says has it, but not while held', () => {
    const el = add('<button>Menu</button>')
    const matches = vi.spyOn(el, 'matches').mockReturnValue(true)
    expect(showsRing(el)).toBe(true)
    holdRing()
    expect(showsRing(el)).toBe(false)
    key('Tab')
    matches.mockImplementation(() => {
      throw new SyntaxError('unknown pseudo-class')
    })
    expect(showsRing(el)).toBe(true)
  })
})
