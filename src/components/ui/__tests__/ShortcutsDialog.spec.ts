import { settle } from './setup'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { ShortcutsDialog } from '@/components/ui/shortcuts-dialog'
import { shortcutList } from '@/lib/shortcutList'

const Page = defineComponent({
  setup() {
    const open = ref(false)
    return () => [
      h('button', { id: 'opener', type: 'button', onClick: () => (open.value = true) }, 'Keys'),
      h(ShortcutsDialog, {
        groups: shortcutList({ ask: true, fullscreen: true }),
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
      }),
    ]
  },
})

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const opener = () => document.getElementById('opener')!

async function openList(): Promise<void> {
  wrapper = mount(Page, { attachTo: document.body })
  opener().focus()
  opener().click()
  await settle()
}

async function press(key: string, repeat = false): Promise<void> {
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true }),
  )
  await settle()
}

describe('shortcutList (K383)', () => {
  const names = (has: { ask: boolean; fullscreen: boolean }) =>
    shortcutList(has).flatMap((g) => g.rows.map((r) => r.name))

  it('leaves out Ask and Full screen where there is none', () => {
    expect(names({ ask: true, fullscreen: true })).toEqual(
      expect.arrayContaining(['Ask', 'Full screen']),
    )
    const without = names({ ask: false, fullscreen: false })
    expect(without).not.toContain('Ask')
    expect(without).not.toContain('Full screen')
  })

  it('gives no key two jobs, but for Q, which opens the menu and closes what’s open (K395)', () => {
    const keys = shortcutList({ ask: true, fullscreen: true }).flatMap((g) =>
      g.rows.flatMap((r) => r.keys),
    )
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual(['Q'])
  })
})

describe('ShortcutsDialog (K383)', () => {
  it('is a modal dialog named by its title, focus on the panel so no ring shows', async () => {
    await openList()
    const el = dialog()!
    expect(el.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(el.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Keyboard shortcuts',
    )
    expect(document.activeElement).toBe(el)
  })

  it('draws each shortcut with its keys, either one with "or" between', async () => {
    await openList()
    const rows = [...dialog()!.querySelectorAll('[data-slot="shortcut"]')].map((row) => [
      row.querySelector('dt')!.textContent,
      [...row.querySelectorAll('kbd')].map((k) => k.textContent),
    ])
    expect(rows).toContainEqual(['Ask', ['C']])
    expect(rows).toContainEqual(['Menu', ['M', 'Q']])
    for (const section of dialog()!.querySelectorAll('section'))
      expect(document.getElementById(section.getAttribute('aria-labelledby')!)!.tagName).toBe('H3')
  })

  it.each(['?', 'Escape'])('closes on %s, focus back where it was', async (key) => {
    await openList()
    await press(key)
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(opener())
  })

  it('closes from ×, and stays open for another key or a held ?', async () => {
    await openList()
    await press('a')
    await press('?', true)
    expect(dialog()).not.toBeNull()
    dialog()!.querySelector<HTMLElement>('[aria-label="Close"]')!.click()
    await settle()
    expect(dialog()).toBeNull()
  })
})
