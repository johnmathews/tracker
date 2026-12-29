/**
 * A planner screen (PlannerScreen card, K24): on the planner's screens a section fills the screen
 * under the fixed week (K88), and its content (the SectionHeader over the WeekGrid) starts at its
 * top, like a page's, with the arrow to the next screen at its foot (K114). The section also carries `data-planner-screen`, which
 * useScreenSprint finds it by (K38). In Edit plan each section is a screen too, at least the window
 * less the sticky bar (`--bar-height`, measured by AppNavbar), its content from the top and any
 * space over left empty at its foot (K99); unfolded, from where the view's starts, under a bar the
 * band's height, so the grid stays put as Edit plan opens (W7, `--edit-screen-top`). On paper it is an ordinary section.
 */
export const SCREEN =
  'full:flex full:min-h-[calc(100dvh-var(--week-band))] full:flex-col full:px-(--screen-pad-x) full:pt-(--screen-gap-top) full:pb-(--screen-pad-bottom) short:pt-2 short:pb-1.5 edit:mt-0 edit:flex edit:min-h-[calc(100dvh-var(--bar-height,0px))] edit:flex-col edit:border-0 edit:pt-(--edit-screen-top) edit:pb-(--screen-pad-bottom)'

/**
 * The Today screen's id among the planner's screens (K432), where a tracker's screen has its
 * tracker's id: `data-tracker`, the current tracker, `screenIds`. A tracker's id never has a colon
 * (`isTrackerId`).
 */
export const TODAY_SCREEN = ':today'
/** What the band, the way back and the arrows call it. */
export const TODAY_NAME = 'Today'

/** The id of a screen's heading, which labels the screen: a tracker's, or Today's. */
export function screenHeadingId(id: string): string {
  return id === TODAY_SCREEN ? 'today-heading' : `tracker-${id}-heading`
}

/**
 * The WeekGrid on a screen: it takes the height the SectionHeader leaves. Edit plan's too, so its
 * rows share the screen and stop where the view's do (K281).
 */
export const SCREEN_GRID = 'full:min-h-0 full:flex-1 edit:min-h-0 edit:flex-1 folded:flex-none'

/** An empty tracker's Add in its grid (K338); also a `data-add`, so Add's focus returns to it. */
export const EMPTY_ADD = '[data-slot="empty-add"]'

/**
 * A tracker's Add button inside `root` (`data-add`, K104, K109): the one on show, since a short
 * screen's Edit plan swaps the worded Add for an icon (K284); where none is drawn yet, the worded
 * one.
 */
export function addIn(root: ParentNode | null | undefined): HTMLElement | null {
  const adds = [...(root?.querySelectorAll<HTMLElement>('[data-add]') ?? [])]
  return (
    adds.find((el) => el.getClientRects().length > 0) ??
    adds.find((el) => el.dataset.slot !== 'section-add') ??
    adds[0] ??
    null
  )
}
