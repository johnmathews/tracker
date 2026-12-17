import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  forgetViewRows,
  measureViewRows,
  rememberViewRows,
  viewRowStyle,
  viewRows,
} from '@/lib/viewRows'

/** Edit plan's rows at the view's height (K281). */

afterEach(() => {
  document.body.innerHTML = ''
  forgetViewRows()
  vi.restoreAllMocks()
})

/** Two trackers' screens: Strength with an open group's heading first, Cardio with no rows. */
function page(): void {
  document.body.innerHTML = `
    <section data-planner-screen data-tracker="exercise">
      <table role="grid"><tbody>
        <tr data-row-kind="group" data-open><th></th><td data-h="48"></td></tr>
        <tr data-row-kind="member"><th></th><td data-h="77.14"></td></tr>
      </tbody></table>
    </section>
    <section data-planner-screen data-tracker="cardio">
      <table role="grid"><tbody></tbody></table>
    </section>
    <section data-planner-screen data-tracker="diet">
      <table role="grid"><tbody>
        <tr data-row-kind="item"><th></th><td data-h="0"></td></tr>
      </tbody></table>
    </section>
    <section data-planner-screen data-tracker="exercise" data-wrap-copy>
      <table role="grid"><tbody>
        <tr data-row-kind="item"><th></th><td data-h="12"></td></tr>
      </tbody></table>
    </section>`
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return { height: Number(this.dataset.h ?? 0) } as DOMRect
  })
}

describe('the view’s rows, as Edit plan opens (K281)', () => {
  it('measures each tracker’s row, never an open group’s heading nor a wrap copy (K92), and skips a tracker without', () => {
    page()
    expect([...measureViewRows(document)]).toEqual([['exercise', 77.14]])
  })

  it('holds Edit plan’s rows at that height, and lets main.css size them once forgotten', () => {
    page()
    rememberViewRows()
    expect(viewRowStyle('exercise', true)).toEqual({
      '--grid-row-min': '77.14px',
      '--grid-row-max': '77.14px',
    })
    expect(viewRowStyle('exercise', false)).toEqual({})
    expect(viewRowStyle('cardio', true)).toEqual({})
    forgetViewRows()
    expect(viewRows.size).toBe(0)
    expect(viewRowStyle('exercise', true)).toEqual({})
  })

  it('leaves out a tight list on a laptop, whose rows are each their own height (Q7 B)', () => {
    page()
    // main.css sets `--grid-row-fill: auto` there; Edit plan's rows, the same content, keep it.
    document
      .querySelector<HTMLElement>('[data-tracker="exercise"] [role="grid"]')!
      .style.setProperty('--grid-row-fill', 'auto')
    expect([...measureViewRows(document)]).toEqual([])
  })
})
