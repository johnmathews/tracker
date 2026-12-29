import { computed, ref, type Ref } from 'vue'
import {
  PICKS,
  PICK_KEYS,
  givenPicks,
  type AccountPick,
  type PortableSettings,
} from '@/lib/accountSettings'

type Value<K extends AccountPick> = (typeof PICKS)[K]['shown']
type Choice<K extends AccountPick> = NonNullable<PortableSettings[K]>

/** The press animation picked keeps `pressAnimation` free for what plays (K205). */
type Name<K extends AccountPick> = K extends 'pressAnimation' ? 'pressAnimationPick' : K
/** Each pick's value: the account's, or what shows until it is known. */
type Values = { [K in AccountPick as Name<K>]: Ref<Value<K>> }
/**
 * Whether each came from the server, a cache that carried it, or the person. Until then its value
 * is a stand-in, never sent or cached: a tab that hasn't read it would reset the saved one (F1).
 */
type Known = { [K in AccountPick as `${K}Known`]: Ref<boolean> }
/** Each pick's setter, from Settings: a value it doesn't take, or the known one again, is nothing. */
type Setters = { [K in AccountPick as `set${Capitalize<K>}`]: (next: Choice<K>) => void }

/**
 * The account's picks as the planner store shows them, all from the table of them (`PICKS`):
 * for `weekTitle`, `weekTitle`, `weekTitleKnown` and `setWeekTitle`. `changed` runs after the
 * person sets one.
 */
export function createAccountPicks(changed: () => void) {
  const values = {} as Record<AccountPick, Ref<unknown>>
  const known = {} as Record<AccountPick, Ref<boolean>>
  const state: Record<string, unknown> = {}

  function set(key: AccountPick, next: unknown): void {
    if (!PICKS[key].takes(next) || (known[key].value && next === values[key].value)) return
    values[key].value = next
    known[key].value = true
    changed()
  }

  for (const key of PICK_KEYS) {
    values[key] = ref(PICKS[key].shown)
    known[key] = ref(false)
    state[key === 'pressAnimation' ? 'pressAnimationPick' : key] = values[key]
    state[`${key}Known`] = known[key]
    state[`set${key[0]!.toUpperCase()}${key.slice(1)}`] = (next: unknown) => set(key, next)
  }

  /** Take the picks that `settings` gives; the rest stay as this tab has them. */
  function adopt(settings: Partial<PortableSettings>): void {
    for (const [key, value] of Object.entries(givenPicks(settings)) as [AccountPick, unknown][]) {
      values[key].value = value
      known[key].value = true
    }
  }

  /** Forget them all, on sign-out. */
  function clear(): void {
    for (const key of PICK_KEYS) {
      values[key].value = PICKS[key].shown
      known[key].value = false
    }
  }

  /** The known ones, to send, cache and compare. */
  const sent = computed(
    () =>
      givenPicks(
        Object.fromEntries(
          PICK_KEYS.filter((key) => known[key].value).map((key) => [key, values[key].value]),
        ),
      ) as Partial<PortableSettings>,
  )

  return { state: state as Values & Known & Setters, adopt, clear, sent }
}
