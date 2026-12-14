/**
 * Which groups are open on this device (K277, K279). A group is folded until someone opens it, and
 * stays as they left it on this device only: the state is in `localStorage`, never in the account.
 * A group is named by its tracker and its row key (`g:` and its name in lower case).
 */
import { ref } from 'vue'
import { readKey, writeKey } from '@/lib/storage'

export const OPEN_GROUPS_KEY = 'tracker-open-groups-v1'

/** The open groups as stored: a list of `tracker|g:name`; anything else reads as none. */
function read(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(readKey(OPEN_GROUPS_KEY) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [])
  } catch {
    return new Set()
  }
}

const open = ref<Set<string>>(new Set())

/** One tracker's groups: whether each is open, and a way to open or fold it. */
export function useOpenGroups(tracker: () => string) {
  // Each grid reads the device's state as it mounts, so a new page load (or a test) starts fresh.
  open.value = read()
  const id = (key: string) => `${tracker()}|${key}`
  return {
    isOpen: (key: string): boolean => open.value.has(id(key)),
    toggle(key: string): void {
      const next = new Set(open.value)
      if (!next.delete(id(key))) next.add(id(key))
      open.value = next
      writeKey(OPEN_GROUPS_KEY, [...next])
    },
    /** A group renamed (K282) stays as it was: open under its new key if it was open. */
    move(from: string, to: string): void {
      if (from === to || !open.value.has(id(from))) return
      const next = new Set(open.value)
      next.delete(id(from))
      next.add(id(to))
      open.value = next
      writeKey(OPEN_GROUPS_KEY, [...next])
    },
  }
}
