import { describe, expect, it } from 'vitest'
import { groupDay, type MemberDay } from '@/lib/groupDay'

const day = (mark: MemberDay['mark'], count = 0, run = false): MemberDay => ({ mark, count, run })

describe('a folded group’s day (K277, K278)', () => {
  it('is an empty box when no item is marked', () => {
    expect(groupDay([])).toBeNull()
    expect(groupDay([day(null), day(null, 3)])).toBeNull()
  })

  it('adds up the counted sets, a plain mark and a run adding 1 each', () => {
    // 3 sets, 2 sets, a plain great, a run (its count is its recovery, K240).
    expect(
      groupDay([
        day('great-solid', 3),
        day('partial-solid', 2),
        day('great'),
        day('great-solid', 4, true),
      ])?.count,
    ).toBe(7)
  })

  it('takes the best mark of the day’s pen: great, else partial, else missed', () => {
    expect(groupDay([day('missed'), day('great-solid', 3), day('partial')])?.mark).toBe('great')
    expect(groupDay([day('missed-hatch'), day('partial-solid', 1)])?.mark).toBe('partial')
    expect(groupDay([day('missed'), day('missed-solid', 1)])).toEqual({ mark: 'missed', count: 2 })
  })
})
