import { defineStore } from 'pinia'
import { computed, ref, watch, type ComputedRef } from 'vue'
import { trackerWork } from '@/lib/api'
import type { Work } from '@/lib/programmes'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'

/**
 * The weeks a plain tracker's Work charts cover (K291): eight, as the mockup
 * 261216-plan-changes-from-a-day drew them, for the activity's chart and the tracker's page alike,
 * so the two line up.
 */
export const PLAIN_WEEKS = 8

/** Why a read failed: no connection, or the server's own problem. */
export type WorkFailure = 'offline' | 'server'

/**
 * A plain tracker's work (K289, work-charts spec §7), as `GET /api/trackers/{id}/work` last sent
 * it. The server counts it (W4, P4), so the app reads it once the tracker's changes have reached
 * the server, as a programme's chart shows after sync, and again whenever the tracker's plan, day
 * values or marks change, or this week does. Nothing is kept on the device: offline, a chart read
 * this session stays, and one never read says it can't load.
 */
export const useWorkStore = defineStore('work', () => {
  const planner = usePlannerStore()
  const session = useSessionStore()
  const sync = useSyncStore()
  const trackers = useTrackersStore()

  /**
   * Each plain tracker's work by its id: missing until read, null when the server has none for it
   * (a 404 for a tracker not on the server yet, a 409 for a programme's).
   */
  const byTracker = ref<Record<string, Work | null>>({})
  /** Why the last read of a tracker failed, while it has; a success clears it. */
  const failures = ref<Record<string, WorkFailure>>({})
  /** What each tracker's last finished read was of (`stamp`), and the read in flight's. */
  const readOf: Record<string, string> = {}
  const reading: Record<string, string> = {}
  /** Bumped by each read, so only the latest one's reply is kept. */
  const seq: Record<string, number> = {}

  /** A tracker with amounts to chart: not a programme's (its run has its work), not a food one. */
  function charts(id: string): boolean {
    return !trackers.isProgramme(id) && trackers.typeOf(id).plan !== 'food'
  }

  /** What a read would be of: this week, and the tracker's plans, day values, marks and counts. */
  function stamp(id: string): string {
    return JSON.stringify([
      planner.currentWeekKey,
      trackers.plansOf(id),
      trackers.planDaysOf(id),
      trackers.logOf(id),
      trackers.countsOf(id),
    ])
  }

  /**
   * Read the tracker's work, unless it is already read as it stands, is being read, or has changes
   * still on their way to the server (they would be missing from it). A failed read is tried again
   * at the next ask.
   */
  async function ensure(id: string): Promise<void> {
    if (!sync.loaded || sync.pending > 0 || !session.user || !charts(id)) return
    const at = stamp(id)
    if (reading[id] === at) return
    if (readOf[id] === at && !failures.value[id] && Object.hasOwn(byTracker.value, id)) return
    reading[id] = at
    const n = (seq[id] = (seq[id] ?? 0) + 1)
    const user = session.user
    const res = await trackerWork(id, PLAIN_WEEKS, user)
    if (seq[id] !== n || session.user !== user) return
    delete reading[id]
    readOf[id] = at
    const failed = { ...failures.value }
    delete failed[id]
    if (res.ok) byTracker.value = { ...byTracker.value, [id]: res.data }
    else if (res.error.kind === 'offline' || res.error.kind === 'server')
      failed[id] = res.error.kind
    else byTracker.value = { ...byTracker.value, [id]: null }
    failures.value = failed
  }

  /** Another user signed in, or out: nothing read for the last one is theirs. */
  watch(
    () => session.user,
    () => {
      byTracker.value = {}
      failures.value = {}
      for (const map of [readOf, reading, seq])
        for (const key of Object.keys(map)) delete map[key as keyof typeof map]
    },
  )

  return { byTracker, failures, ensure, stamp }
})

/**
 * A plain tracker's work for a page that shows it: read as soon as the tracker's changes have
 * synced, and again whenever they change, a write lands or the connection comes back. A failed read
 * is tried again after the account's next good one. `work` is undefined until the first read, null
 * when the server has none; `failure` says why the last read failed.
 */
export function useTrackerWork(id: () => string): {
  work: ComputedRef<Work | null | undefined>
  failure: ComputedRef<WorkFailure | null>
} {
  const store = useWorkStore()
  const sync = useSyncStore()
  watch(
    () => [id(), sync.loaded, sync.pending, sync.status, sync.reads, store.stamp(id())],
    () => void store.ensure(id()),
    { immediate: true },
  )
  return {
    work: computed(() => store.byTracker[id()]),
    failure: computed(() => store.failures[id()] ?? null),
  }
}
