import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/**
 * Keyboard navigation for a WeekGrid table: the WAI-ARIA grid pattern with a roving tabindex
 * (brand/design-system/project/components/WeekGrid, Accessibility).
 *
 * - **Cells.** The grid's rows are its heading, body and footer rows. In the heading only a cell
 *   holding a widget joins in (a day's name, the button that marks a rest day, K223): the empty
 *   corner and any plain header aren't stops (a screen reader reads them with each cell). In the
 *   other rows every cell joins in except an `aria-hidden` one (the empty cell under "Week" in the
 *   Picked row). A cell's focus target is its one widget (the `widget` selector: the DayMark
 *   button, a day's name) when it has one, else the cell itself.
 * - **One tab stop.** Exactly one target has `tabindex="0"`; every other has -1. It starts on the
 *   first target matching `start` (today's DayMark in the first row), else the first widget outside
 *   the row names (the first day of a week that isn't this one), else the first one in a row name,
 *   else the first cell, else a day's name
 *   (a grid with no rows); once a cell has been focused it is the last cell focused. Rows coming
 *   and going (adding, removing, another week) are picked up by a MutationObserver; a tab stop
 *   whose row has gone falls back to the start.
 * - **Keys.** Arrows move cell by cell and never wrap; Up from the first row reaches the day names,
 *   and Up from a row name lands on Monday's (the corner is skipped). Home and End go to the first
 *   and last cell in the row, Ctrl+Home and Ctrl+End to the first and last cell of the grid
 *   (Monday's name first). Space and Enter are the widget's own (a DayMark toggles; a day's name
 *   toggles its rest day; Enter on a name's link opens the item's page in one press, F9, and Space
 *   on it does nothing); on a cell without one they do nothing.
 * - **Controls inside a cell.** Anything else focusable in a cell (a note's button beside the
 *   name's link) is parked at `tabindex="-1"`, so Tab doesn't stop on every row's controls. F2 on
 *   the cell lets them back into the Tab order and focuses the first; Tab and Shift+Tab move among
 *   them (Shift+Tab from the first returns to the cell, which keeps the tab stop), arrows stay with
 *   the control, and Escape parks them and puts focus back on the cell. Leaving the cell parks them
 *   too. Focus that reaches a control some other way (a click, or focus a popover puts back) lets
 *   that cell's controls in just the same.
 */
export interface GridNavOptions {
  /** A cell's one widget, which takes the cell's focus: the DayMark button. */
  widget: string
  /** Where the tab stop starts: today's DayMark. */
  start: string
  /**
   * Controls that keep their own place in the Tab order and their own keys, outside the grid's one
   * tab stop: Edit plan's grips (K276). Never parked, and focusing one doesn't enter its cell.
   */
  free?: string
}

export interface GridNav {
  /** Re-reads the rows: one tab stop, every other target at -1, new controls parked. */
  sync(): void
  destroy(): void
}

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]'
/** On a parked control: its own tabindex from before ("" when it had none). */
const PARKED = 'data-grid-parked'

export function createGridNav(table: HTMLTableElement, options: GridNavOptions): GridNav {
  let stop: HTMLElement | null = null
  /** Whether the stop is a cell someone focused, rather than the start. */
  let chosen = false
  /** The cell whose controls are in the Tab order, if any. */
  let entered: HTMLTableCellElement | null = null

  /** The heading's rows, then the body's, then the footer's (as `table.rows` lists them). */
  const rows = (): HTMLTableRowElement[] => [...table.rows]
  const inHead = (cell: Element): boolean => cell.parentElement!.parentElement === table.tHead
  /** A cell that joins in: in the heading, only one holding a widget (a day's name, K223). */
  const navigable = (cell: Element): cell is HTMLTableCellElement =>
    cell.getAttribute('aria-hidden') !== 'true' &&
    (!inHead(cell) || cell.querySelector(options.widget) !== null)
  const cellsOf = (row: HTMLTableRowElement): HTMLTableCellElement[] =>
    [...row.cells].filter(navigable)
  const targetOf = (cell: HTMLTableCellElement): HTMLElement =>
    cell.querySelector<HTMLElement>(options.widget) ?? cell
  const isFree = (el: EventTarget | null): boolean =>
    options.free !== undefined && el instanceof Element && el.closest(options.free) !== null
  const controlsIn = (cell: HTMLTableCellElement): HTMLElement[] => {
    const target = targetOf(cell)
    return [...cell.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => el !== target && !isFree(el),
    )
  }

  /** The cell holding an event's target, if it's in this grid's rows. */
  function cellOf(node: EventTarget | null): HTMLTableCellElement | null {
    const cell = (node as Element).closest<HTMLTableCellElement>('td, th')
    return cell && navigable(cell) && rows().includes(cell.parentElement as HTMLTableRowElement)
      ? cell
      : null
  }

  function park(cell: HTMLTableCellElement): void {
    for (const el of controlsIn(cell)) {
      if (el.hasAttribute(PARKED)) continue
      el.setAttribute(PARKED, el.getAttribute('tabindex') ?? '')
      el.tabIndex = -1
    }
  }

  function unpark(cell: HTMLTableCellElement): void {
    for (const el of cell.querySelectorAll<HTMLElement>(`[${PARKED}]`)) {
      const own = el.getAttribute(PARKED)!
      el.removeAttribute(PARKED)
      if (own === '') el.removeAttribute('tabindex')
      else el.setAttribute('tabindex', own)
    }
  }

  // Focus leaves one cell (focusout parks it) before it enters another.
  function enter(cell: HTMLTableCellElement): void {
    unpark(cell)
    entered = cell
  }

  function leave(cell: HTMLTableCellElement): void {
    park(cell)
    entered = null
  }

  function setStop(target: HTMLElement): void {
    if (stop && stop !== target) stop.tabIndex = -1
    target.tabIndex = 0
    stop = target
    chosen = true
  }

  function sync(): void {
    const cells = rows().flatMap(cellsOf)
    for (const cell of cells) if (cell !== entered) park(cell)
    const targets = cells.map(targetOf)
    // The start can move (rows arriving in an empty grid); a cell someone focused stays put. It is
    // in the rows, and on a day's name only when the grid has no rows.
    if (!chosen || !targets.includes(stop!)) {
      chosen = false
      const body = cells.filter((c) => !inHead(c)).map(targetOf)
      stop =
        body.find((t) => t.matches(options.start)) ??
        body.find((t) => t.matches(options.widget) && !t.closest('th')) ??
        body.find((t) => t.matches(options.widget)) ??
        body[0] ??
        targets[0] ??
        null
    }
    for (const t of targets) t.tabIndex = t === stop ? 0 : -1
  }

  /** Where a navigation key goes from `cell`: a cell, null to stay put, undefined if not one. */
  function destination(cell: HTMLTableCellElement, ev: KeyboardEvent) {
    const all = rows()
    const row = cell.parentElement as HTMLTableRowElement
    const r = all.indexOf(row)
    const c = cell.cellIndex
    const along = (step: number) => {
      const cells = cellsOf(row).filter((x) => (step > 0 ? x.cellIndex > c : x.cellIndex < c))
      return (step > 0 ? cells[0] : cells.at(-1)) ?? null
    }
    const down = (step: number) => {
      const to = all[r + step]
      const next = to?.cells[c]
      if (next && navigable(next)) return next
      // The heading's corner isn't a stop: Up from a row name lands on Monday's name.
      if (to && next && c === 0 && inHead(next)) return cellsOf(to)[0] ?? null
      return null
    }
    switch (ev.key) {
      case 'ArrowRight':
        return along(1)
      case 'ArrowLeft':
        return along(-1)
      case 'ArrowDown':
        return down(1)
      case 'ArrowUp':
        return down(-1)
      case 'Home':
        return ev.ctrlKey ? all.flatMap(cellsOf)[0]! : cellsOf(row)[0]!
      case 'End':
        return ev.ctrlKey ? all.flatMap(cellsOf).at(-1)! : cellsOf(row).at(-1)!
    }
    return undefined
  }

  function onKeydown(ev: KeyboardEvent): void {
    if (isFree(ev.target)) return
    const cell = cellOf(ev.target)
    if (!cell) return
    const target = targetOf(cell)
    if (ev.target !== target) {
      // In one of the cell's controls: only Escape is the grid's.
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      leave(cell)
      target.focus()
      return
    }
    // F2 lets a cell's other controls in. Enter stays the widget's own (a DayMark steps, a name's
    // link opens the item's page, F9).
    if (ev.key === 'F2' && controlsIn(cell).length > 0) {
      ev.preventDefault()
      enter(cell)
      controlsIn(cell)
        .find((el) => el.tabIndex >= 0 && !el.matches(':disabled'))
        ?.focus()
      return
    }
    if (
      (target === cell && (ev.key === ' ' || ev.key === 'Enter')) ||
      (target.matches('a') && ev.key === ' ')
    ) {
      // Nothing to act on (a total, the Picked row), or a link, which Space doesn't follow; Space
      // would scroll the page.
      ev.preventDefault()
      return
    }
    const next = destination(cell, ev)
    if (next === undefined) return
    ev.preventDefault()
    if (next) targetOf(next).focus()
  }

  function onFocusin(ev: FocusEvent): void {
    if (isFree(ev.target)) return
    const cell = cellOf(ev.target)
    if (!cell) return
    const target = targetOf(cell)
    setStop(target)
    if (ev.target !== target && entered !== cell) enter(cell)
  }

  function onFocusout(ev: FocusEvent): void {
    if (entered && !entered.contains(ev.relatedTarget as Node | null)) leave(entered)
  }

  const observer = new MutationObserver(sync)
  observer.observe(table, { childList: true, subtree: true })
  table.addEventListener('keydown', onKeydown)
  table.addEventListener('focusin', onFocusin)
  table.addEventListener('focusout', onFocusout)
  sync()

  return {
    sync,
    destroy() {
      observer.disconnect()
      table.removeEventListener('keydown', onKeydown)
      table.removeEventListener('focusin', onFocusin)
      table.removeEventListener('focusout', onFocusout)
    },
  }
}

/** Runs `createGridNav` on the table in `table` while the component is mounted. */
export function useGridNav(table: Readonly<Ref<HTMLTableElement | null>>, options: GridNavOptions) {
  let nav: GridNav | undefined
  onMounted(() => (nav = createGridNav(table.value!, options)))
  onBeforeUnmount(() => nav?.destroy())
}
