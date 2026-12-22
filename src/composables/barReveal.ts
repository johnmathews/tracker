import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/** The bar's id, which each tracker's week button controls on a short screen (K284). */
export const BAR_ID = 'week-bar'

/**
 * In Edit plan on a short screen (K284), the bar brought down over the screen by a tracker's week
 * button, "Week 51 ⌄" at the end of its title line (2A), until a press outside it or Esc puts it
 * back. The bar's AppNavbar reads it and puts it back; each TrackerSection's week button sets it:
 * the two are siblings.
 */
export const barDown = ref(false)

/**
 * The tracker's name as the band's title (K350, mockup 261219-name-title), on the band and as Edit
 * plan's field in the bar: at the title's size while it fits its room, else a size smaller at a
 * time, down to the section title's (--fs-section), then cut with an ellipsis by its own CSS. The
 * room is the element's own width (its padding kept), so the band's name and the bar's field, laid
 * out alike, come to the same size. Text doesn't always narrow in proportion to its size (Linux
 * hints glyphs to whole pixels), so the size is scaled by the room over the width, then measured
 * again. Out of sight (no width) nothing changes.
 *
 * The words are measured by a Range over them, to the fraction of a pixel, against the room inside
 * the padding: whole pixels let a name a fraction too wide pass as fitting, and then its ellipsis
 * cut the last letters (K370, the phone's Edit plan line). They fit within one layout unit (1/64
 * px), since a field that shrinks to its words has exactly their width as its room. Where a Range
 * can't measure (jsdom) the element's scroll width stands in.
 */
export function fitBandName(el: HTMLElement): void {
  el.style.removeProperty('font-size')
  if (el.clientWidth <= 0) return
  const css = getComputedStyle(el)
  const pad = parseFloat(css.paddingLeft) + parseFloat(css.paddingRight) || 0
  // The floor, the section title's size, as the element would draw it.
  el.style.fontSize = 'var(--fs-section)'
  const floor = parseFloat(getComputedStyle(el).fontSize)
  el.style.removeProperty('font-size')
  for (let pass = 0; pass < 4; pass++) {
    const { words, room } = measureName(el, pad)
    if (words <= room + LAYOUT_UNIT) return
    const size = parseFloat(getComputedStyle(el).fontSize)
    if (!(size > floor)) return
    const scaled = Math.floor(((size * room) / words) * 100) / 100
    el.style.fontSize = `${Math.max(floor, Math.min(size - 0.5, scaled))}px`
  }
}

/** The finest step a browser lays text out to, in px. */
const LAYOUT_UNIT = 1 / 64

/** The name's words' width and the room for them inside `el`'s padding, in px. */
function measureName(el: HTMLElement, pad: number): { words: number; room: number } {
  const range = document.createRange?.()
  range?.selectNodeContents(el)
  const words = range && 'getBoundingClientRect' in range ? range.getBoundingClientRect().width : 0
  if (words > 0) return { words, room: el.getBoundingClientRect().width - pad }
  // Whole pixels, with half a pixel's grace.
  return { words: el.scrollWidth - pad, room: el.clientWidth - pad + 0.5 }
}

/**
 * How the Header is reached on the planner's screens (Header card, Out of sight; K25). Edit plan
 * is where the bar is in view: sticky at the top, so the page sits below it and it covers nothing
 * (K27); the sidebar's Edit plan goes there (K369), and the E key.
 *
 * - **Keyboard:** the bar floats over the screen while focus is inside it (by CSS), so Tab still
 *   reaches it; Escape takes focus out of it.
 */
export function useBarEscape(bar: Ref<HTMLElement | null>, overlay: Ref<boolean>): void {
  function onKeydown(ev: KeyboardEvent): void {
    if (!overlay.value || ev.key !== 'Escape') return
    const active = document.activeElement as HTMLElement | null
    if (active && bar.value?.contains(active)) active.blur()
  }
  onMounted(() => document.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
}
