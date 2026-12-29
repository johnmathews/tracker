import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PICKS, normalisePortableSettings } from '@/lib/accountSettings'
import { usePlannerStore } from '@/stores/planner'

/**
 * The account's settings as both sides must know them: fixtures/settings.json, which
 * api/tests/test_settings.py holds the API's table to.
 */
type Rule = { default: unknown; saved?: true; retired?: true } & (
  { flag: true } | { choices: unknown[] } | { from: number; to: number }
)
const FILE = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../fixtures/settings.json'), 'utf8'),
) as { plain: string[]; settings: Record<string, Rule>; refused: unknown[] }
const RULES = Object.entries(FILE.settings)
const LIVE = RULES.filter(([, rule]) => !rule.retired)

/** Every value a setting takes. */
function values(rule: Rule): unknown[] {
  if ('flag' in rule) return [true, false]
  if ('choices' in rule) return rule.choices
  return Array.from({ length: rule.to - rule.from + 1 }, (_, i) => rule.from + i)
}

/** A setting's value, whether it is known, and its setter, by its name in the planner store. */
function inStore(key: string) {
  const store = usePlannerStore() as unknown as Record<string, unknown>
  const shown = key === 'pressAnimation' ? 'pressAnimationPick' : key
  const setter = `set${key[0]!.toUpperCase()}${key.slice(1)}`
  return {
    read: () => [store[shown], store[`${key}Known`]],
    set: (v: unknown) => (store[setter] as (v: unknown) => void)(v),
  }
}

describe('the account’s settings', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 23, 18, 0) })
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.useRealTimers())

  it('has the settings both sides share in its table, but the retired ones', () => {
    expect(Object.keys(PICKS).sort()).toEqual(LIVE.map(([key]) => key).sort())
    const everything = Object.fromEntries([
      ...FILE.plain.map((key) => [key, undefined]),
      ...RULES.map(([key, rule]) => [key, values(rule).at(-1)]),
      ['itemSections', { food: { order: ['history', 'notes', 'details', 'plan'], hidden: [] } }],
    ])
    const known = [...FILE.plain, ...LIVE.map(([key]) => key)]
    expect(Object.keys(normalisePortableSettings(everything)).sort()).toEqual(known.sort())
  })

  it.each(LIVE)('takes the values of %s and nothing else', (key, rule) => {
    const read = (v: unknown) =>
      normalisePortableSettings({ [key]: v }) as unknown as Record<string, unknown>
    for (const value of values(rule)) expect(read(value)[key]).toBe(value)
    const ends = 'from' in rule ? [rule.from - 1, rule.to + 1, String(rule.from)] : []
    const others = [undefined, ...FILE.refused, ...ends].filter((v) => !values(rule).includes(v))
    expect(others.filter((v) => key in read(v))).toEqual([])
  })

  it.each(LIVE)('shows the default of %s until the account’s is known', (key, rule) => {
    const planner = usePlannerStore()
    const setting = inStore(key)
    const sent = () => planner.portableSettings() as Record<string, unknown>
    expect(setting.read()).toEqual([rule.default, false])
    expect(key in sent()).toBe(false)
    const other = values(rule).find((v) => v !== rule.default)
    planner.adopt({ accent: '#30d158', [key]: other })
    expect(setting.read()).toEqual([other, true])
    expect(sent()[key]).toBe(other)
    // Settings without it, from a tab before it, keep what this tab knows.
    planner.adopt({ accent: '#30d158' })
    expect(setting.read()).toEqual([other, true])
    // Signing out forgets it.
    planner.clear()
    expect(setting.read()).toEqual([rule.default, false])
    expect(planner.savedSettings()).toBeNull()
  })

  it.each(LIVE)('is set by the person: %s', (key, rule) => {
    const planner = usePlannerStore()
    const setting = inStore(key)
    // The value on show counts too: the account has none until it is picked.
    const first = rule.default ?? values(rule)[0]
    setting.set(first)
    expect(setting.read()).toEqual([first, true])
    expect(planner.savedSettings()).toEqual({ accent: '#30d158', [key]: first })
    for (const value of values(rule)) {
      setting.set(value)
      expect(planner.savedSettings()).toEqual({ accent: '#30d158', [key]: value })
    }
  })
})
