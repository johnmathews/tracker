/**
 * A folded group's day (K277, K278): one box for the day, as a counted set's box is drawn (K198),
 * with the day's sets added up over the group's items, and the pen of the day's best mark.
 */
import { markKind, type Mark, type MarkKind } from '@/lib/storage'

/** One item of the group on one day: its mark, its counted sets, and whether it is a run. */
export type MemberDay = { mark: Mark | null; count: number; run: boolean }

/** The group's box on a day: the best mark's kind, and the number drawn on it. */
export type GroupDay = { mark: MarkKind; count: number }

/**
 * The group's day, or null for an empty box. Each marked item adds its counted sets; a mark with
 * no count adds 1, and so does a run, whose count is its recovery (K240). The pen is the best
 * mark of the day (K278): `great` when any item met its sets or was marked great, else `partial`
 * when any was partial, else `missed`.
 */
export function groupDay(members: readonly MemberDay[]): GroupDay | null {
  const marked = members.filter((m) => m.mark !== null)
  if (!marked.length) return null
  const kinds = new Set(marked.map((m) => markKind(m.mark!)))
  const count = marked.reduce((n, m) => n + (m.run || m.count < 1 ? 1 : m.count), 0)
  const mark = kinds.has('great') ? 'great' : kinds.has('partial') ? 'partial' : 'missed'
  return { mark, count }
}
