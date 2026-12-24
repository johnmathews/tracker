import { readonly, ref } from 'vue'

/*
 * The focus ring and shortcuts (K409). A browser rings whatever has focus once a key was the last
 * thing pressed (`:focus-visible`), so a shortcut that puts focus back on Menu rings it, though
 * nobody is moving by the keyboard. So a shortcut holds the ring back, everywhere, until a key that
 * moves focus (Tab, the arrows) is pressed. Focus itself is never touched: a screen reader and the
 * next Tab go on from where it is.
 *
 * `<html data-ring-held>` says so to main.css, which draws no ring then, except on a field, whose
 * ring says where the letters go. Code that asks for `:focus-visible` to show something asks
 * `showsRing`.
 */

const held = ref(false)
/** A shortcut was the last key to act: no ring is drawn, and no Tooltip opens on focus. */
export const ringHeld = readonly(held)

/**
 * The dialog the ring came back in, by Tab in a dialog a shortcut opened. Once it closes the ring is
 * held again: S, Tab, Escape leaves none on Menu, as S, Escape doesn't.
 */
let backIn: HTMLElement | null = null

const MOVES = ['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'F2']
const DIALOG = '[role="dialog"], [role="alertdialog"]'
/** A field, in which every key but Tab moves the cursor and not focus. */
const FIELD = 'input:not([type="radio"], [type="checkbox"]), textarea, select, [contenteditable]'

function set(on: boolean): void {
  held.value = on
  document.documentElement.toggleAttribute('data-ring-held', on)
}

/** After a shortcut: no ring until focus is moved by a key. */
export function holdRing(): void {
  backIn = null
  set(true)
}

function onKeydown(event: KeyboardEvent): void {
  if (!held.value || !MOVES.includes(event.key)) return
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target instanceof Element ? event.target : null
  if (event.key !== 'Tab' && target?.closest(FIELD)) return
  backIn = target?.closest<HTMLElement>(DIALOG) ?? null
  set(false)
}

function onFocus(): void {
  if (backIn && (!backIn.isConnected || backIn.dataset.state === 'closed')) holdRing()
}

let watching = false
/**
 * Watches for the keys that bring the ring back; once is enough for the page. In the capture phase,
 * so the ring is settled before a handler of the key or of the focus asks for it: an arrow that is
 * itself a shortcut (another week) then holds it again.
 */
export function watchRing(): void {
  if (watching) return
  watching = true
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('focus', onFocus, true)
}

/** Whether `el` has focus with its ring drawn; a browser that can't say, yes. */
export function showsRing(el: Element): boolean {
  if (held.value) return false
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}
