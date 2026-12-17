/**
 * Edit plan's rows at the view's height (K281). Edit plan shows the Mon–Sun week, and main.css
 * sizes its rows and boxes as the view it was opened from would (`--view-days`): at the view's
 * tallest row, or at the rows' own height where that is less. Where a tracker's few rows share the
 * screen instead, the view's screen and Edit plan's leave slightly different heights (the week's
 * band against the bar and its controls), so the shares would differ by a pixel or three. So as
 * Edit plan opens, each tracker's row height is measured in the view and Edit plan holds its rows
 * there; a window that changes size in Edit plan lets main.css size them again.
 *
 * A tight list on a laptop (mockup 261217-edit-plan-icons, Q7 B) is left alone: each of its rows is
 * its own content's height (main.css's `--grid-row-fill: auto`), the same in Edit plan as in the
 * view, and Edit plan keeps the view's mark (useTightList), so its rows stay where they were.
 */
import { shallowReactive } from 'vue'

/** Each tracker's row height in the view as Edit plan opened, in px, by tracker id. */
export const viewRows = shallowReactive(new Map<string, number>())

/**
 * A row's day cell in each tracker's grid, measured: an item's row or a folded group's, never an
 * open group's heading, which is a shorter line (K279). A tracker with no such row is left out, and
 * so is one whose rows each take their own content's height (a tight list on a laptop).
 */
export function measureViewRows(root: ParentNode): Map<string, number> {
  const rows = new Map<string, number>()
  for (const screen of root.querySelectorAll<HTMLElement>(
    '[data-planner-screen][data-tracker]:not([data-wrap-copy])',
  )) {
    const grid = screen.querySelector<HTMLElement>('[role="grid"]')
    if (grid && getComputedStyle(grid).getPropertyValue('--grid-row-fill').trim() === 'auto')
      continue
    const cell = grid?.querySelector<HTMLElement>('tr[data-row-kind]:not([data-open]) > td')
    const height = cell?.getBoundingClientRect().height ?? 0
    if (height > 0) rows.set(screen.dataset.tracker!, height)
  }
  return rows
}

/** Remember the view's rows, as Edit plan opens: call it before the page changes. */
export function rememberViewRows(root: ParentNode = document): void {
  viewRows.clear()
  for (const [id, height] of measureViewRows(root)) viewRows.set(id, height)
}

/** Forget them: Edit plan closed, or the window changed size. */
export function forgetViewRows(): void {
  viewRows.clear()
}

/**
 * A tracker's grid's style in Edit plan: its rows held at the view's height, as the least and the
 * most a row takes (main.css's `--grid-row-min` and `--grid-row-max`); none when not measured.
 */
export function viewRowStyle(id: string, editing: boolean): Record<string, string> {
  const height = editing ? viewRows.get(id) : undefined
  return height ? { '--grid-row-min': `${height}px`, '--grid-row-max': `${height}px` } : {}
}
