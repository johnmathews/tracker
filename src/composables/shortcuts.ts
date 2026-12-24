import { onBeforeUnmount, onMounted } from 'vue'
import { holdRing, watchRing } from '@/composables/focusRing'
import { closeSidebarForKey, sidebarOpen } from '@/composables/sidebar'

/**
 * Whether a key press belongs to something else, so a shortcut leaves it alone (K91): typing in a
 * field, a press with Ctrl, ⌘ or Alt (the browser's and the system's own shortcuts), a held key
 * repeating, a key mid-composition, one a handler already took, and any key while a dialog, a
 * menu or a popover is open, which has its own keys (Esc closes it, and only it: Edit's menu in
 * Edit plan, K369). `overSidebar` leaves the open sidebar out: a page's shortcut works from inside
 * it (K376), and a sidebar on its way out (its slide) holds no key back.
 */
export function ownedElsewhere(event: KeyboardEvent, overSidebar = false): boolean {
  if (event.defaultPrevented || event.repeat || event.isComposing) return true
  if (event.ctrlKey || event.metaKey || event.altKey) return true
  const target = event.target
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null)
  )
    return true
  const sidebar = overSidebar
    ? '[data-slot="sidebar"]'
    : '[data-slot="sidebar"][data-state="closed"]'
  const dialog = `[role="dialog"]:not(${sidebar})`
  return (
    document.querySelector(
      `${dialog}, [role="alertdialog"], [role="menu"], [data-slot="popover-content"]`,
    ) !== null
  )
}

/** The × of a dialog, which Q and X press (K395): one per dialog. */
const DIALOG_CLOSE = '[data-dialog-close]'

/**
 * The open dialog a letter key may act on (K395): the one on top, which holds the focus and which
 * nothing hides from a screen reader. None while a letter would be typed, while a menu or a popover
 * is open over it, or with the sidebar open, which has keys of its own. A field that
 * takes only a number has no use for a letter, so Labs' steppers don't hold the key back.
 */
export function dialogForKey(event: KeyboardEvent): HTMLElement | null {
  if (event.defaultPrevented || event.repeat || event.isComposing) return null
  if (event.ctrlKey || event.metaKey || event.altKey || sidebarOpen.value) return null
  const target = event.target
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null) &&
    target.getAttribute('role') !== 'spinbutton'
  )
    return null
  if (document.querySelector('[role="menu"], [data-slot="popover-content"]')) return null
  const open = [
    ...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]'),
  ].filter(
    (d) =>
      d.dataset.slot !== 'sidebar' &&
      d.dataset.state !== 'closed' &&
      d.closest('[aria-hidden="true"]') === null,
  )
  return open.find((d) => d.contains(document.activeElement)) ?? open.at(-1) ?? null
}

/** Q or X (K395): presses the dialog's own ×, or Escape where it has none (K404), after a number being typed has been taken. */
export function closeDialog(dialog: HTMLElement): boolean {
  const close = dialog.querySelector<HTMLElement>(DIALOG_CLOSE)
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement) focused.blur()
  if (close) {
    close.click()
    return true
  }
  // The activity modal on a laptop has no × (K404): Q and X close it as Escape does (K395),
  // through the dialog's own Escape listener on the document, not a field's.
  if (!dialog.matches('[role="dialog"]')) return false
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  return true
}

/*
 * The focus a pointer left (K283). A press with the mouse or a finger focuses what it pressed (a
 * day's box, a group's heading) without the focus ring, but the next key pressed makes a browser
 * ring it (`:focus-visible`), even a shortcut meant for the page, such as E for Edit plan. So the
 * element a pointer press last focused is noted, and a shortcut that runs takes focus off it.
 * Focus that a key moved (Tab, the grid's arrows) is the keyboard's, and keeps its ring.
 */
let pointerLed = false
let pressed: Element | null = null
let watching = false
function watchPointerFocus(): void {
  if (watching) return
  watching = true
  document.addEventListener('pointerdown', () => (pointerLed = true), true)
  document.addEventListener('keydown', () => (pointerLed = false), true)
  document.addEventListener(
    'focusin',
    (event) => (pressed = pointerLed ? (event.target as Element) : null),
    true,
  )
}

/** After a shortcut: focus off what a pointer press left it on, so no ring comes up there. */
export function dropPointerFocus(): void {
  if (pressed && pressed === document.activeElement && pressed instanceof HTMLElement)
    pressed.blur()
  pressed = null
}

/**
 * Single-key shortcuts while the component is mounted (K91). `keys` maps a key, lower case as
 * `KeyboardEvent.key` gives it ("e", "escape"), to what it does; it is read on each press, so the
 * map can depend on state. A key with nothing mapped, or returning false, is left to the page. A
 * shortcut that runs takes focus off whatever a pointer press left it on (K283), and holds the
 * focus ring back wherever focus goes next (K409). With the sidebar
 * open a shortcut closes it and does its work (K376); Escape only closes it, as the sidebar's own.
 */
export function useShortcuts(keys: () => Record<string, (() => boolean | void) | undefined>) {
  function onKeydown(event: KeyboardEvent): void {
    const overSidebar = sidebarOpen.value && event.key !== 'Escape'
    if (ownedElsewhere(event, overSidebar)) return
    const run = keys()[event.key.toLowerCase()]
    if (run && run() !== false) {
      if (overSidebar) closeSidebarForKey()
      event.preventDefault()
      dropPointerFocus()
      holdRing()
    }
  }
  onMounted(() => {
    watchPointerFocus()
    watchRing()
    window.addEventListener('keydown', onKeydown)
  })
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
