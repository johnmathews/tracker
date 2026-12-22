import { cva } from 'class-variance-authority'

export { default as Sidebar } from './Sidebar.vue'
export { default as SidebarGroup } from './SidebarGroup.vue'
export { default as SidebarItem } from './SidebarItem.vue'

/**
 * The sidebar (brand/design-system/project/components/Sidebar, K369): full height from the left,
 * over the page and the scrim, on `panel` with the line on its open edge and the overlay shadow,
 * 320px wide and never closer than 56px to the window's far edge. On a short screen (a phone on its
 * side, K374) it is 660px wide, a column per group, so every item is in sight in 390px. It slides
 * in and out over 240ms (main.css, `sidebar-in` and `sidebar-out`), at once under reduced motion,
 * and doesn't print.
 */
export const sidebarVariants = cva([
  'fixed inset-y-0 left-0 z-50 flex w-[min(calc(100%-56px),320px)] flex-col short:w-[min(calc(100%-56px),660px)]',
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
 * in label type, radius-md, the tile under the pointer), and at the end its key or a detail in
 * caption type, ink-secondary. Keyboard focus takes the global solid 2px ring, inset so the body's edge keeps it.
 * On a short screen an item is 44px tall, the least a target may be (K374).
 */
export const sidebarItemVariants = cva([
  'flex min-h-12 w-full short:min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-left label text-ink no-underline select-none',
  'hover:bg-tile focus-visible:-outline-offset-2',
  'motion-safe:transition-[background-color] motion-safe:duration-120 motion-safe:ease-out',
  '[&_svg]:pointer-events-none [&_svg]:size-5.5 [&_svg]:shrink-0',
])

/**
 * A group's heading: label type in ink-secondary, on the items' left edge, 28px above, clear of
 * Close or the item before it (K372). On a short screen each heading tops its column, 4px down
 * (K374).
 */
export const sidebarHeadingVariants = cva([
  'mx-3 mt-7 mb-1 truncate label text-ink-secondary short:mt-1',
])
