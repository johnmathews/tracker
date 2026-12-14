export { default as GroupField } from './GroupField.vue'

/** A group the field offers (GroupField card, K280): its name, and how many items it has. */
export type GroupOption = { name: string; size: number }

/** What the field offers for `typed`: the groups whose names hold it, then a new one if none is it. */
export function groupOffers(
  groups: readonly GroupOption[],
  typed: string,
): { name: string; size: number | null }[] {
  const q = typed.trim().toLowerCase()
  const found = groups.filter((g) => !q || g.name.toLowerCase().includes(q))
  const exact = groups.some((g) => g.name.toLowerCase() === q)
  return [...found, ...(q && !exact ? [{ name: typed.trim(), size: null }] : [])]
}
