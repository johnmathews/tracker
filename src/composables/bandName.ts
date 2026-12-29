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
