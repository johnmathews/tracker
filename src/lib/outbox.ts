import { ref } from 'vue'
import { parseJson, readKey, removeKey, writeKey } from '@/lib/storage'
import { type Op, type Queued, opKey, upgradeQueued, isQueued, newId, union } from '@/lib/syncOps'

/**
 * The outbox: the changes this device has yet to send, in order, kept in the browser's storage under
 * `storageKey()` so that closing the page loses none. The sync store sends them.
 */
export function createOutbox(storageKey: () => string) {
  /** How many wait. */
  const pending = ref(0)
  /**
   * The queued operations while storage won't take them (full or blocked), or null while it holds
   * them. Storage may still hold an older outbox then, so these are the ones that count (K447).
   */
  let unsaved: Queued[] | null = null
  const failed = ref(false)

  function read(): Queued[] {
    if (unsaved) return unsaved
    const ops = parseJson(readKey(storageKey()))
    return Array.isArray(ops) ? ops.map(upgradeQueued).filter(isQueued) : []
  }

  /** Save the outbox, or keep it in memory when storage won't take it. */
  function write(ops: Queued[]): void {
    let saved = true
    if (ops.length) saved = writeKey(storageKey(), ops)
    else removeKey(storageKey())
    unsaved = saved ? null : ops
    failed.value = !saved
    pending.value = ops.length
  }

  /**
   * Add operations, each replacing any queued one for the same plan, cell, details, settings or
   * tracker change. A details write that replaces a lifted one is lifted too: it still has the old
   * note to replace. One that replaces a write asking for pins asks for them too, the weeks of
   * both (JOH-9): the server has yet to write them. It keeps the newer edit's `current` (K195),
   * and one that replaces a write clearing the days clears them too (K419), unless days are back.
   * A tracker change that replaces one with a new colour sends the colour too (K434).
   * Each keeps what the replaced one had sent (`sent`, K445).
   *
   * A plan takes the replaced one's place in the queue, and anything else goes last. The marks
   * queued after a plan need it on the server first: a count is kept only on an item that counts
   * sets in the plan the server holds (K446).
   */
  function enqueue(ops: Op[]): void {
    const keys = new Set(ops.map(opKey))
    const outbox = read()
    const lifted = new Set<string>()
    const cleared = new Set<string>()
    const pinned = new Map<string, { pins: string[]; current?: string }>()
    const coloured = new Set<string>()
    const sent = new Map<string, string[]>()
    for (const op of outbox) {
      if (op.sent) sent.set(opKey(op), op.sent)
      if (op.kind === 'tracker-patch' && op.colour) coloured.add(opKey(op))
      if (op.kind !== 'details') continue
      if (op.lifted) lifted.add(opKey(op))
      if (op.daysCleared) cleared.add(opKey(op))
      if (op.pins) pinned.set(opKey(op), { pins: op.pins, current: op.current })
    }
    const queued = ops.map((op): Queued => {
      const key = opKey(op)
      const own = { id: newId(), ...(sent.has(key) ? { sent: sent.get(key)! } : {}) }
      if (op.kind === 'tracker-patch' && coloured.has(key)) return { ...op, colour: true, ...own }
      if (op.kind !== 'details') return { ...op, ...own }
      const before = pinned.get(key)
      return {
        ...op,
        ...(lifted.has(key) ? { lifted: true as const } : {}),
        ...(cleared.has(key) ? { daysCleared: true as const } : {}),
        ...(before || op.pins ? { pins: union(before?.pins ?? [], op.pins ?? []) } : {}),
        ...((op.current ?? before?.current) ? { current: op.current ?? before?.current } : {}),
        ...own,
      }
    })
    const plans = new Map(queued.filter((op) => op.kind === 'plan').map((op) => [opKey(op), op]))
    const kept = outbox.flatMap((op) => {
      const key = opKey(op)
      const plan = plans.get(key)
      plans.delete(key)
      if (plan) return [plan]
      return keys.has(key) ? [] : [op]
    })
    write([...kept, ...queued.filter((op) => op.kind !== 'plan' || plans.has(opKey(op)))])
  }

  /** Note what a queued operation is about to send, before it goes: its reply may never come. */
  function noteSent(op: Queued, print: string): void {
    if (op.sent?.includes(print)) return
    write(read().map((q) => (q.id === op.id ? { ...q, sent: [...(q.sent ?? []), print] } : q)))
  }

  /** Drop a sent operation, unless a newer one for the same key has replaced it meanwhile. */
  function dequeue(sent: Queued): void {
    write(read().filter((op) => op.id !== sent.id))
  }

  /** Count what storage holds, as another tab or the last visit left it. */
  function count(): void {
    pending.value = read().length
  }

  /** Nobody is signed in: storage keeps what waits, and this forgets it. */
  function reset(): void {
    pending.value = 0
    unsaved = null
    failed.value = false
  }

  return { pending, failed, read, write, enqueue, noteSent, dequeue, count, reset }
}
export type Outbox = ReturnType<typeof createOutbox>
