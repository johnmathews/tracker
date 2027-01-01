import type { ProgrammeOrder } from '@/lib/programmeOrder'

/**
 * John's order on Fri 1 Jan 2027, as the server sends it: Kettlebells (`k`), Heavy Clubs (`h`) and
 * Bodyweight (`b`), twice a week each, from Mon 28 Dec 2026.
 */
export function fridayOrder(): ProgrammeOrder {
  const first = { tracker: 'k', items: ['swing', 'clean', 'getup'] }
  const second = { tracker: 'k', items: ['swing', 'clean', 'squat'] }
  const clubs = { tracker: 'h', items: ['in', 'out', 'cast'] }
  const body = { tracker: 'b', items: ['push', 'hang', 'back', 'fold', 'shin', 'deck'] }
  const rest = { tracker: null, items: [], runs: false }
  return {
    rev: 'o1',
    today: '2027-01-01',
    rows: [
      { ...second, runs: true, date: '2027-01-01', done: null },
      { ...clubs, runs: true, date: '2027-01-02', done: null },
      { ...body, runs: true, date: null, done: '2026-12-31' },
      { ...rest, date: '2027-01-03', done: null },
      { ...first, runs: true, date: '2027-01-04', done: null },
      { ...clubs, runs: true, date: '2027-01-05', done: null },
      { ...body, runs: true, date: '2027-01-06', done: null },
    ],
    goals: { k: 2, h: 2, b: 2 },
    sessions: {
      k: { count: 2, items: { swing: [1, 2], clean: [1, 2], getup: [1], squat: [2] } },
      h: { count: 1, items: { in: [1], out: [1], cast: [1] } },
      b: {
        count: 1,
        items: { push: [1], hang: [1], back: [1], fold: [1], shin: [1], deck: [1] },
      },
    },
    members: [
      {
        from: '2026-12-28',
        items: { k: ['swing', 'clean', 'getup', 'squat'], h: clubs.items, b: body.items },
      },
    ],
    days: {
      '2026-12-28': first,
      '2026-12-29': first,
      '2026-12-30': clubs,
      '2026-12-31': clubs,
      '2027-01-01': second,
      '2027-01-02': clubs,
      '2027-01-04': first,
      '2027-01-05': clubs,
      '2027-01-06': body,
    },
    lists: {
      today: { tracker: 'k', items: ['swing', 'clean'] },
      tomorrow: clubs,
      restToday: false,
      restTomorrow: false,
      missed: [
        { tracker: 'k', item: 'getup', date: '2026-12-29' },
        { tracker: 'b', item: 'shin', date: '2026-12-31' },
        { tracker: 'b', item: 'deck', date: '2026-12-31' },
      ],
    },
  }
}
