import type { ChangePreview, ChangeRequest, Run } from '@/lib/programmes'
import { dateKey, fromKey } from '@/lib/dates'
import { RUN } from './programmeExamples'

/** The example run's today is seven weeks after the ItemPage card's, Wed 28 Oct. */
const WEEKS_APART = 7

/** The example run (programmeExamples.ts) seven weeks earlier, so both have the same today. */
export function earlierRun(): Run {
  return JSON.parse(
    JSON.stringify(RUN).replace(/\d{4}-\d{2}-\d{2}/g, (day) => {
      const at = fromKey(day)
      at.setDate(at.getDate() - WEEKS_APART * 7)
      return dateKey(at)
    }),
  ) as Run
}

/**
 * The plan after a change, standing in for the server, which the style guide hasn't: a Set value
 * counts from its day on, but not in a deload; an Edit week changes its week alone. An increase is
 * kept as it was, since working out its weeks is the server's.
 */
export function changed(run: Run, { change, from }: ChangeRequest): Run {
  const next = structuredClone(run)
  if (change.type === 'set-value' || change.type === 'edit-week') {
    for (const week of next.grid.weeks) {
      const values = week.cells[change.activity as string]?.values as
        Record<string, number> | undefined
      if (!values || week.days.at(-1)!.date < from) continue
      const its =
        change.type === 'set-value'
          ? week.label === null
          : week.programmeWeeks.includes(change.week as number)
      if (its) values[change.field as string] = change.value as number
    }
  }
  const seq = Math.max(0, ...run.log.map((e) => e.seq)) + 1
  next.log.unshift({ ...run.log[0]!, seq, from, change, undoneBy: null })
  next.rev = `sg-rev-${seq}`
  return next
}

/** A programmes store's two steps of a change, over a plan kept on the page. */
export function onPage(read: () => Run, write: (run: Run) => void) {
  const before = new Map<number, Run>()
  const after = (request: ChangeRequest) => {
    const { change } = request
    const was = change.type === 'undo' ? before.get(change.change as number) : undefined
    return was ? structuredClone(was) : changed(read(), request)
  }
  return {
    previewChange: (_: string, request: ChangeRequest) =>
      Promise.resolve({
        ok: true as const,
        data: { rev: read().rev, grid: after(request).grid } as ChangePreview,
      }),
    confirmChange: (_: string, request: ChangeRequest) => {
      const was = structuredClone(read())
      const next = after(request)
      if (request.change.type !== 'undo') before.set(next.log[0]!.seq, was)
      write(next)
      return Promise.resolve({ ok: true as const, data: next })
    },
  }
}
