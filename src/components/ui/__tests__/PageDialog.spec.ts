import { settle } from './setup'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  Teleport,
  defineComponent,
  h,
  inject,
  reactive,
  ref,
  watchEffect,
  type PropType,
} from 'vue'
import { mount } from '@vue/test-utils'
import { PAGE_DIALOG, PageDialog, pageDialogVariants, scrimVariants } from '@/components/ui/dialog'
import { FOLDED } from '@/components/ui/programme-grid'

/** Content that teleports a button into the foot, as ItemPage and NewTrackerPage do. */
const Content = defineComponent({
  setup() {
    const slots = inject(PAGE_DIALOG, null)
    return () =>
      h('div', [
        h('label', ['Name', h('input', { id: 'name' })]),
        slots?.foot &&
          h(Teleport, { to: slots.foot, defer: true }, [
            h('button', { id: 'arrange', type: 'button' }, 'Options'),
          ]),
      ])
  },
})

/** Content that asks for the × back, as ItemPage does with no Save (K404). */
const KeepClose = defineComponent({
  props: { keep: { type: Object as PropType<{ on: boolean }>, required: true } },
  setup(props) {
    const slots = inject(PAGE_DIALOG, null)
    watchEffect(() => slots?.keepClose(props.keep.on))
    return () => null
  },
})

/** A page with an opener and the page dialog: a field in its body, and an action in its foot. */
const Page = defineComponent({
  props: {
    prevent: { type: Boolean, default: false },
    kicker: { type: Boolean, default: false },
    height: { type: String as PropType<'full' | 'fit'>, default: 'full' },
    foot: { type: Boolean, default: false },
    closeFoldedOnly: { type: Boolean, default: false },
    keep: { type: Object as PropType<{ on: boolean }>, default: null },
  },
  setup(props) {
    const open = ref(false)
    return () =>
      h('div', [
        h('button', { id: 'opener', type: 'button', onClick: () => (open.value = true) }, 'Add'),
        h('button', { id: 'elsewhere', type: 'button' }, 'Elsewhere'),
        h(
          PageDialog,
          {
            title: 'Exercise',
            kicker: props.kicker,
            height: props.height,
            foot: props.foot,
            closeFoldedOnly: props.closeFoldedOnly,
            open: open.value,
            'onUpdate:open': (value: boolean) => (open.value = value),
            onCloseAutoFocus: (e: Event) => {
              if (props.prevent) {
                e.preventDefault()
                document.getElementById('elsewhere')!.focus()
              }
            },
          },
          {
            default: () => [
              h('label', ['Name', h('input', { id: 'name' })]),
              props.keep && h(KeepClose, { keep: props.keep }),
            ],
            ...(props.foot
              ? { foot: () => h('button', { id: 'add', type: 'button' }, 'Add tracker') }
              : {}),
          },
        ),
      ])
  },
})

function byId(id: string): HTMLElement {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} not found`)
  return el
}

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')

async function open(props: Record<string, unknown> = {}): Promise<void> {
  mount(Page, { attachTo: document.body, props })
  byId('opener').focus()
  byId('opener').click()
  await settle()
  expect(dialog()).not.toBeNull()
}

function pressEscape(): void {
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  )
}

describe('PageDialog (the Dialog card’s page size, K319)', () => {
  it('is a modal dialog labelled by its title, with no description', async () => {
    await open()
    const el = dialog()!
    expect(el.getAttribute('data-slot')).toBe('page-dialog')
    expect(el.getAttribute('aria-modal')).toBe('true')
    const title = document.getElementById(el.getAttribute('aria-labelledby')!)
    expect(title?.textContent?.trim()).toBe('Exercise')
    expect(el.hasAttribute('aria-describedby')).toBe(false)
  })

  it('heads itself with the title, then Close; the body after', async () => {
    await open()
    const head = dialog()!.querySelector('[data-slot="page-dialog-head"]')!
    expect(head.querySelector('h2')?.textContent?.trim()).toBe('Exercise')
    const buttons = [...head.querySelectorAll('button')].map(
      (b) => b.getAttribute('aria-label') ?? b.textContent,
    )
    expect(buttons).toEqual(['Close'])
    expect(dialog()!.querySelector('[data-slot="page-dialog-body"] #name')).not.toBeNull()
    expect(dialog()!.querySelector('[data-slot="page-dialog-foot"]')).toBeNull()
  })

  it('draws the title as the kind over a page, small, when it is a kicker', async () => {
    await open({ kicker: true })
    const title = dialog()!.querySelector('[data-slot="page-dialog-title"]')!
    expect(title.tagName).toBe('P')
    expect(title.className).toContain('text-ink-secondary')
    // Folded, the page heads itself with the kind: the head's copy is for screen readers only.
    expect(title.className).toContain('folded:sr-only')
  })

  it('has a foot for the content’s actions when asked', async () => {
    await open({ foot: true })
    const foot = dialog()!.querySelector('[data-slot="page-dialog-foot"]')!
    expect(foot.querySelector('#add')).not.toBeNull()
  })

  it('gives the content a place for its own actions in the foot (K385)', async () => {
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            PageDialog,
            { title: 'Exercise', open: true, foot: true },
            { default: () => h(Content) },
          )
      },
    })
    mount(Host, { attachTo: document.body })
    await settle()
    const foot = dialog()!.querySelector('[data-slot="page-dialog-foot"]')!
    expect(foot.querySelector('#arrange')).not.toBeNull()
  })

  it('dims the page behind with the system’s scrim', async () => {
    await open()
    const scrim = document.querySelector('[data-slot="page-dialog-scrim"]')!
    expect(scrim.className).toBe(scrimVariants())
    expect(scrim.className).toContain('bg-scrim')
    expect(scrim.className).toContain('opacity-40')
  })

  it('Escape closes it and focus returns to what opened it', async () => {
    await open()
    expect(dialog()!.contains(document.activeElement)).toBe(true)
    pressEscape()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(byId('opener'))
  })

  it('× closes it', async () => {
    await open()
    dialog()!.querySelector<HTMLElement>('[aria-label="Close"]')!.click()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(byId('opener'))
  })

  it('a consumer that prevents close-auto-focus puts focus where it likes', async () => {
    await open({ prevent: true })
    pressEscape()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(byId('elsewhere'))
  })

  it('stops wheel and touch events inside it and on the scrim from reaching the page', async () => {
    await open()
    let heard = 0
    const count = () => heard++
    window.addEventListener('wheel', count)
    window.addEventListener('touchmove', count)
    byId('name').dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }))
    byId('name').dispatchEvent(new Event('touchmove', { bubbles: true }))
    document
      .querySelector('[data-slot="page-dialog-scrim"]')!
      .dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }))
    window.removeEventListener('wheel', count)
    window.removeEventListener('touchmove', count)
    expect(heard).toBe(0)
  })

  it('is 960u wide, never wider than the window less its margins, and the window’s height less 48u', () => {
    const full = pageDialogVariants({ height: 'full' })
    expect(full).toContain('calc(var(--u)*960)')
    expect(full).toContain('100%-2*var(--page-dialog-x)')
    expect(full).toContain('h-[calc(100dvh-2*var(--page-dialog-y))]')
    expect(full).toContain('rounded-lg')
    expect(full).toContain('border-line')
    expect(full).toContain('shadow-overlay')
    // Fit: as tall as its content, up to the same height.
    const fit = pageDialogVariants({ height: 'fit' })
    expect(fit).toContain('h-fit')
    expect(fit).toContain('max-h-[calc(100dvh-2*var(--page-dialog-y))]')
  })

  it('is wide for Settings, 1120u, and narrow for Profile, 720u, under the same margins (K339)', () => {
    const wide = pageDialogVariants({ width: 'wide' })
    expect(wide).toContain(
      'w-[min(calc(100%-2*var(--page-dialog-x)),max(26rem,calc(var(--u)*1120)))]',
    )
    expect(wide).not.toContain('calc(var(--u)*960)')
    const narrow = pageDialogVariants({ width: 'narrow', height: 'fit' })
    expect(narrow).toContain(
      'w-[min(calc(100%-2*var(--page-dialog-x)),max(26rem,calc(var(--u)*720)))]',
    )
    expect(narrow).toContain('h-fit')
    expect(pageDialogVariants()).toContain('calc(var(--u)*960)')
  })

  it('split, leaves the body to the content: a line under the head, no scroll and no padding (K339)', async () => {
    const wrapper = mount(PageDialog, {
      props: { title: 'Settings', open: true, split: true, width: 'wide' },
      slots: { default: () => h('div', { 'data-slot': 'page-dialog-part' }, 'Appearance') },
      attachTo: document.body,
    })
    await settle()
    const body = document.querySelector<HTMLElement>('[data-slot="page-dialog-body"]')!
    expect(body.hasAttribute('data-split')).toBe(true)
    expect(body.className).toContain('border-t')
    expect(body.className).not.toContain('overflow-y-auto')
    expect(body.className).not.toMatch(/(^| )px-/)
    expect(document.querySelector('[data-slot="page-dialog-title"]')!.tagName).toBe('H2')
    wrapper.unmount()
  })

  it('covers the screen folded (a phone, an iPad held upright), with no edge', () => {
    const classes = pageDialogVariants()
    expect(classes).toContain('folded:h-full')
    expect(classes).toContain('folded:w-full')
    expect(classes).toContain('folded:rounded-none')
    expect(classes).toContain('folded:border-0')
  })

  it('is compact for an activity: a line under its head, the name under the title and Group beside them, in the page’s look (K326, K330)', async () => {
    const Named = defineComponent({
      setup() {
        const slots = inject(PAGE_DIALOG, null)!
        return () =>
          h('div', [
            h(Teleport, { to: slots.name!, defer: true }, [h('h1', { id: 'name' }, 'Squats')]),
            h(Teleport, { to: slots.beside!, defer: true }, [h('span', { id: 'group' }, 'Group')]),
          ])
      },
    })
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            PageDialog,
            { title: 'Exercise', kicker: true, compact: true, sectionLook: 'bands', open: true },
            { default: () => h(Named) },
          )
      },
    })
    mount(Host, { attachTo: document.body })
    await settle()
    const el = dialog()!
    expect(el.getAttribute('data-compact')).toBe('')
    expect(el.getAttribute('data-section-look')).toBe('bands')
    const head = el.querySelector('[data-slot="page-dialog-head"]')!
    expect(head.className).toContain('border-b')
    expect(head.className).toContain('border-line')
    // The name under the kind, in one column; Group after that column.
    const title = head.querySelector('[data-slot="page-dialog-title"]')!
    expect(title.parentElement!.contains(byId('name'))).toBe(true)
    expect(title.parentElement!.contains(byId('group'))).toBe(false)
    expect(head.contains(byId('group'))).toBe(true)
    // The body's padding is the compact one: 24u at the sides.
    const body = el.querySelector('[data-slot="page-dialog-body"]')!
    expect(body.className).toContain('px-[max(24px,calc(var(--u)*24))]')
    expect(head.querySelector('[aria-label="Close"]')!.className).toContain(
      'size-[max(40px,calc(var(--u)*40))]',
    )
  })

  it('has no places for a name or Group when it is not compact', async () => {
    let places: { name: string | null; beside: string | null } | null = null
    const Peek = defineComponent({
      setup() {
        places = inject(PAGE_DIALOG, null)
        return () => h('p', 'Body')
      },
    })
    const Host = defineComponent({
      setup() {
        return () => h(PageDialog, { title: 'New tracker', open: true }, { default: () => h(Peek) })
      },
    })
    mount(Host, { attachTo: document.body })
    await settle()
    expect(places!.name).toBeNull()
    expect(places!.beside).toBeNull()
    expect(dialog()!.hasAttribute('data-compact')).toBe(false)
    expect(dialog()!.hasAttribute('data-section-look')).toBe(false)
  })
})

describe('PageDialog with the keyboard up (K355)', () => {
  /** A phone (main.css's `folded`) or a laptop, an 844px layout viewport, and the page's
   * `visualViewport`, which the keyboard shrinks and Safari pans. */
  function screen(folded: boolean) {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: folded && query === FOLDED,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    Object.defineProperty(document.documentElement, 'clientHeight', {
      value: 844,
      configurable: true,
    })
    const vv = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 })
    vi.stubGlobal('visualViewport', vv)
    return (height: number, offsetTop: number, scale = 1) => {
      Object.assign(vv, { height, offsetTop, scale })
      vv.dispatchEvent(new Event('resize'))
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    delete (document.documentElement as unknown as Record<string, unknown>).clientHeight
  })

  it('folded, takes the place and size of the part that shows, and the screen again after', async () => {
    const keyboard = screen(true)
    await open()
    expect(dialog()!.style.height).toBe('')
    keyboard(508, 160)
    await settle()
    expect(dialog()!.style).toMatchObject({ top: '160px', bottom: 'auto', height: '508px' })
    keyboard(844, 0)
    await settle()
    expect(dialog()!.style.height).toBe('')
    expect(dialog()!.style.top).toBe('')
  })

  it('stays the screen’s when zoomed in (a pinch)', async () => {
    const keyboard = screen(true)
    await open()
    keyboard(400, 100, 2)
    await settle()
    expect(dialog()!.style.height).toBe('')
  })

  it('keeps the laptop’s size and place', async () => {
    const keyboard = screen(false)
    await open()
    keyboard(508, 160)
    await settle()
    expect(dialog()!.style.height).toBe('')
    expect(dialog()!.style.top).toBe('')
  })
})

describe('PageDialog’s × with closeFoldedOnly (K404)', () => {
  /** A phone (main.css's `folded`) or a laptop. */
  function screen(folded: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: folded && query === FOLDED,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
  }
  const close = () => dialog()!.querySelector('[aria-label="Close"]')

  afterEach(() => vi.unstubAllGlobals())

  it('has its × without the prop, on a laptop and folded', async () => {
    screen(false)
    await open()
    expect(close()).not.toBeNull()
  })

  it('leaves the × out on a laptop with the prop, and Escape still closes it', async () => {
    screen(false)
    await open({ closeFoldedOnly: true })
    expect(close()).toBeNull()
    pressEscape()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(byId('opener'))
  })

  it('keeps an unseen close for Q and X on a laptop, which closes it as the × did', async () => {
    screen(false)
    await open({ closeFoldedOnly: true })
    const unseen = dialog()!.querySelector<HTMLElement>('[data-dialog-close]')!
    expect(unseen.hidden).toBe(true)
    expect(unseen.getAttribute('aria-label')).toBeNull()
    unseen.click()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(byId('opener'))
  })

  it('gives the × back on a laptop while the content asks for it (a page with no Save)', async () => {
    screen(false)
    const keep = reactive({ on: true })
    await open({ closeFoldedOnly: true, keep })
    expect(close()).not.toBeNull()
    keep.on = false
    await settle()
    expect(close()).toBeNull()
    expect(dialog()!.querySelector('[data-dialog-close]')).not.toBeNull()
  })

  it('keeps the × folded with the prop, and it closes the dialog', async () => {
    screen(true)
    await open({ closeFoldedOnly: true })
    expect(close()).not.toBeNull()
    close()!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await settle()
    expect(dialog()).toBeNull()
  })
})
