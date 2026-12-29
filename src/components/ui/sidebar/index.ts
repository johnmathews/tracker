import { cva } from 'class-variance-authority'

export { default as Sidebar } from './Sidebar.vue'
export { default as SidebarGroup } from './SidebarGroup.vue'
export { default as SidebarItem } from './SidebarItem.vue'
export { default as SidebarRest } from './SidebarRest.vue'

/**
 * The sidebar (brand/design-system/project/components/Sidebar, K369): full height from the left,
 * over the page and the scrim, on `panel` with the line on its open edge and the overlay shadow,
 * `--side-w` wide (320px, or 280px on a laptop, growing with the window; K382, K394) and never closer than 56px to the window's
 * far edge. On a short screen (a phone on its side, K374) it is 700px wide, a column per group, so
 * every item is in sight in 390px. It slides in and out over 240ms (main.css, `sidebar-in` and `sidebar-out`), at once under reduced motion,
 * and doesn't print.
 */
export const sidebarVariants = cva([
  'fixed inset-y-0 left-0 z-50 flex w-[min(calc(100%-56px),var(--side-w))] flex-col low:w-[min(calc(100%-56px),700px)]',
  'border-r border-line bg-panel text-ink shadow-overlay outline-none print:hidden',
  'pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]',
  'motion-safe:data-[state=open]:animate-[sidebar-in_240ms_cubic-bezier(0.2,0,0,1)]',
  'motion-safe:data-[state=closed]:animate-[sidebar-out_240ms_cubic-bezier(0.2,0,0,1)]',
])

/** The scrim behind it: the Dialog's, fading with the slide. */
export const sidebarScrimVariants = cva([
  'fixed inset-0 z-50 bg-scrim opacity-40 print:hidden',
  'motion-safe:data-[state=open]:animate-[scrim-in_240ms_cubic-bezier(0.2,0,0,1)]',
  'motion-safe:data-[state=closed]:animate-[scrim-out_240ms_cubic-bezier(0.2,0,0,1)]',
])

/**
 * One item: the Menu card's (at least 48px, space-3 side padding, a 22px Lucide icon then its name
 * in label type, radius-md, the tile under the pointer), growing with the window to the size of the
 * pages' labels, or a laptop's share of it (`--side-text`, `--side-icon`, `--side-row`; K382,
 * K391), and at the end its key or a
 * detail in caption type, ink-secondary. Keyboard focus takes the global solid 2px ring, inset so
 * the body's edge keeps it.
 * On a short screen an item is 44px tall, the least a target may be (K374).
 */
export const sidebarItemVariants = cva([
  'flex min-h-(--side-row) w-full low:min-h-11 cursor-pointer items-center gap-[calc(var(--side-icon)*0.55)] rounded-md px-3 text-left label text-(length:--side-text) leading-snug text-ink no-underline select-none',
  'hover:bg-tile focus-visible:-outline-offset-2',
  'motion-safe:transition-[background-color] motion-safe:duration-120 motion-safe:ease-out',
  '[&_svg]:pointer-events-none [&_svg]:size-(--side-icon) [&_svg]:shrink-0',
])

/**
 * The space over a group's heading (K375): 40px under Close, 56px under the group before it. A
 * window too short for them takes it from both, down to 16px, before SidebarRest gives way and then
 * the body scrolls. A short screen's columns have none (K374).
 */
export const sidebarSpaceVariants = cva([
  'min-h-4 shrink-[1000] grow-0 basis-14 group-first/sidebar-group:basis-10 low:hidden',
])

/** `rows` items' height, with the 2px between them; none on a short screen, whose groups are columns. */
export function sidebarRows(rows: number): string {
  return `calc(${rows} * (var(--side-row) + 2px) - 2px)`
}

/**
 * A group's heading: label type in ink-secondary, on the items' left edge, under the group's space.
 * On a short screen each heading tops its column, 4px down (K374).
 */
export const sidebarHeadingVariants = cva([
  'mx-3 mb-1 flex-none truncate label text-(length:--side-text) leading-snug text-ink-secondary low:mt-1',
])
