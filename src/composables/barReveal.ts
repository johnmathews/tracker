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
 */
export function fitBandName(el: HTMLElement): void {
  el.style.removeProperty('font-size')
  const room = el.clientWidth
  if (room <= 0) return
  const css = getComputedStyle(el)
  const pad = parseFloat(css.paddingLeft) + parseFloat(css.paddingRight) || 0
  // The floor, the section title's size, as the element would draw it.
  el.style.fontSize = 'var(--fs-section)'
  const floor = parseFloat(getComputedStyle(el).fontSize)
  el.style.removeProperty('font-size')
  for (let pass = 0; pass < 4; pass++) {
    const width = el.scrollWidth
    if (width <= room + 0.5) return
    const size = parseFloat(getComputedStyle(el).fontSize)
    if (!(size > floor)) return
    const scaled = Math.floor(((size * (room - pad)) / (width - pad)) * 100) / 100
    el.style.fontSize = `${Math.max(floor, Math.min(size - 0.5, scaled))}px`
  }
}

/** The edit toggle on show for `on`: the bar's in Edit plan, the band's on the week (1A, 2A). */
export function focusEditToggle(on: boolean): void {
  document
    .querySelector<HTMLElement>(`[data-slot="edit-toggle"][data-place="${on ? 'bar' : 'band'}"]`)
    ?.focus({ preventScroll: true })
}

/**
 * How the Header is reached on the planner's screens (Header card, Out of sight; K25). Edit plan
 * is where the bar is in view: sticky at the top, so the page sits below it and it covers nothing
 * (K27); the edit toggle, at the left end of the week band, goes there (1A), and the E key.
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
