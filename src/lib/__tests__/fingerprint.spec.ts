import { describe, expect, it } from 'vitest'
import { fingerprint } from '@/lib/fingerprint'

describe('fingerprint', () => {
  it('is the same for equal values and differs for a small change', () => {
    const plan = [{ id: 'pu', name: 'Push-ups', reps: 10, target: 4 }]
    expect(fingerprint(plan)).toBe(fingerprint(JSON.parse(JSON.stringify(plan))))
    expect(fingerprint(plan)).not.toBe(fingerprint([{ ...plan[0], target: 5 }]))
    expect(fingerprint(plan)).not.toBe(fingerprint([]))
  })

  it('takes a value JSON has no text for', () => {
    expect(fingerprint(undefined)).toBe(fingerprint(undefined))
  })

  it('finds no two alike among 20,000 near neighbours', () => {
    const prints = Array.from({ length: 20_000 }, (_, i) => fingerprint({ notes: `Set ${i}` }))
    expect(new Set(prints).size).toBe(prints.length)
  })
})
