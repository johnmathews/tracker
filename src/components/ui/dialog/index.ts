import type { CSSProperties, InjectionKey } from 'vue'
import type { VisiblePart } from '@/composables/useKeyboardViewport'
import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as Dialog } from './Dialog.vue'
export { default as PageDialog } from './PageDialog.vue'

/**
 * The layer behind a modal (Dialog and ConfirmDialog cards): `scrim` with the 40% opacity on the
 * layer, never on the colour, so the token stays the one source. It fades in over 120ms, and
 * appears at once under reduced motion. Overlays don't print.
 */
export const scrimVariants = cva([
  'fixed inset-0 z-50 bg-scrim opacity-40 print:hidden',
  'motion-safe:transition-opacity motion-safe:duration-120 motion-safe:ease-out starting:opacity-0',
])

/**
 * A modal panel: panel fill, 1px line border (the edge in dark, where there is no shadow),
 * radius-lg, the overlay shadow, at the page's size (K55): max(24px, 32u) padding (space-4 below
 * 640px). Centred without a transform, 16px from each edge of a phone, and scrolling inside when
 * taller than the screen. It appears without slide, scale or bounce. md is the Dialog's
 * max(416px, 720u), sm the ConfirmDialog's max(400px, 600u).
 */
export const dialogPanelVariants = cva(
  [
    'fixed inset-0 z-50 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto',
    'rounded-lg border border-line bg-panel p-4 text-ink shadow-overlay sm:p-[max(24px,calc(var(--u)*32))] print:hidden',
  ],
  {
    variants: {
      size: {
        md: 'max-w-[max(26rem,calc(var(--u)*720))]',
        sm: 'max-w-[max(25rem,calc(var(--u)*600))]',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
)

/**
 * A small dialog in the activity modal's frame (K384, mockup 261222-margins-keys-dialogs, Q3 and
 * Q4): the title and × over a line, the body, which scrolls when the window is short, and the
 * buttons under a line. The ConfirmDialog and the ShortcutsDialog lay these inside a panel with no
 * padding of its own (`FRAMED`).
 */
export const FRAMED = 'flex flex-col overflow-hidden p-0 sm:p-0'
export const FRAME_HEAD =
  'flex flex-none items-center justify-between gap-4 border-b border-line py-[max(10px,calc(var(--u)*12))] pr-[max(12px,calc(var(--u)*14))] pl-4 sm:pl-[max(24px,calc(var(--u)*24))]'
export const FRAME_BODY =
  'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-[max(16px,calc(var(--u)*20))] sm:px-[max(24px,calc(var(--u)*24))]'
export const FRAME_FOOT =
  'flex flex-none flex-wrap items-center justify-end gap-3 border-t border-line px-4 py-[max(10px,calc(var(--u)*12))] sm:pr-[max(14px,calc(var(--u)*14))]'
export const FRAME_CLOSE = 'size-(--edit-ib) [&_svg]:size-(--edit-ib-icon)'

export type DialogPanelVariants = VariantProps<typeof dialogPanelVariants>

/**
 * The card with the keyboard up (K355): centred in the part of the screen that shows, 16px from
 * its edges, and no taller, so its fields and buttons stay above the keyboard; the card scrolls
 * inside. `shows` from useKeyboardViewport, with the card as its scroller; none while it is null.
 */
export function cardInView(shows: VisiblePart | null): CSSProperties | undefined {
  if (!shows) return undefined
  return {
    top: `${shows.top}px`,
    bottom: `${shows.bottom}px`,
    maxHeight: `calc(${shows.height}px - 2rem)`,
  }
}

/**
 * The Dialog card's page size (K319, mockup 261217-modals-and-fields, Q1 C): a page in a modal, an
 * activity's or New tracker. 960u wide (max(416px, 960u)), never wider than the window less
 * `--page-dialog-x` at each side; `wide` 1120u, Settings', and `narrow` 720u, Profile's (K339) and
 * Customise trackers' (K431).
 * `full` the window's height less `--page-dialog-y` above and below, `fit` as tall as its content
 * up to that. A Dialog's panel otherwise: panel fill, a 1px line
 * border, radius-lg, the overlay shadow, centred without a transform. It appears at once. Folded (a
 * phone, an iPad held upright) it covers the screen with no edge, as a page does. On paper it
 * prints alone, as a page: everything else in <body> stays off it while one is open.
 */
export const pageDialogVariants = cva(
  [
    'fixed inset-0 z-50 m-auto flex flex-col outline-none',
    'rounded-lg border border-line bg-panel text-ink shadow-overlay',
    'folded:h-full folded:max-h-none folded:w-full folded:rounded-none folded:border-0 folded:shadow-none',
    'print:static print:h-auto print:max-h-none print:w-auto print:rounded-none print:border-0 print:shadow-none',
    'print:[body:has(&)>:not([data-slot=page-dialog])]:hidden',
  ],
  {
    variants: {
      width: {
        page: 'w-[min(calc(100%-2*var(--page-dialog-x)),max(26rem,calc(var(--u)*960)))]',
        wide: 'w-[min(calc(100%-2*var(--page-dialog-x)),max(26rem,calc(var(--u)*1120)))]',
        narrow: 'w-[min(calc(100%-2*var(--page-dialog-x)),max(26rem,calc(var(--u)*720)))]',
      },
      height: {
        full: 'h-[calc(100dvh-2*var(--page-dialog-y))]',
        fit: 'h-fit max-h-[calc(100dvh-2*var(--page-dialog-y))]',
      },
    },
    defaultVariants: {
      width: 'page',
      height: 'full',
    },
  },
)

export type PageDialogVariants = VariantProps<typeof pageDialogVariants>

/**
 * Where a page dialog holds the content's own controls: `foot` at its foot; in a compact one (K330), `name` under its title and `beside` after them. Selectors, for
 * a `<Teleport defer>` in the content (ItemPage's name, Group, Options, Remove and Save,
 * NewTrackerPage's Cancel and Add tracker), each null where the dialog has no such place. The
 * injection is null outside a page dialog.
 */
export const PAGE_DIALOG: InjectionKey<{
  foot: string | null
  name: string | null
  beside: string | null
  /**
   * Asks for the × back where `closeFoldedOnly` leaves it out (K404): a page with no Save of its
   * own, such as a programme's activity, would otherwise show no way to close it.
   */
  keepClose: (on: boolean) => void
}> = Symbol('page-dialog')
