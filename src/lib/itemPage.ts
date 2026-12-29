/**
 * The item page's layout (ItemPage card), shared by an item's page and the new item page (K104):
 * Tailwind class lists, at the Settings page's sizes (K51).
 */

/**
 * A section of the page, a row like Settings' (K51, K65): a line rule above it, its h2 in the
 * week's name column (344u), its content beside it, 32u above and below. Folded, the heading over
 * its content; on paper the same, with no rule.
 */
export const ROW =
  'grid grid-cols-[var(--grid-name-w)_minmax(0,1fr)] items-start border-t border-line py-(--set-sec-y) folded:flex folded:flex-col folded:items-stretch folded:gap-4 print:flex print:flex-col print:gap-[calc(var(--u)*18)] print:border-0'
/**
 * A section of an activity's page (K326, K327): its heading over its content, in a column of the
 * page. The account's look sets it apart (main.css, `[data-section-look]`): a tile, a divider
 * after its heading, or a band behind its heading. On paper, none of them.
 */
export const SECTION = 'flex min-w-0 flex-col gap-[max(6px,calc(var(--u)*6))]'
/** A row's content, to the right of its heading; a section's, under it. */
export const BODY = 'flex min-w-0 flex-col gap-[max(10px,calc(var(--u)*10))]'
/** A section's heading. */
export const H2 = 'title-2 text-(length:--set-h2) leading-tight text-ink'
/** The line under a heading, in ink-secondary. */
export const LEDE = 'body max-w-[60ch] text-(length:--set-text) leading-normal text-ink-secondary'

/** The label column's rows of words, read-only (K321): each label beside its value. */
export const PAIRS =
  'grid grid-cols-[var(--label-col)_minmax(0,1fr)] items-baseline gap-x-(--label-gap) gap-y-[calc(var(--u)*16)] folded:gap-y-3'
