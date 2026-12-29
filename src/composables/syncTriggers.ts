import { onBeforeUnmount, onMounted } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'

/**
 * When the app reads the account again: the tab comes back or takes focus, the device is online
 * again, another tab wrote, and every minute. App calls it once; sync stops with it.
 */
export function useSyncTriggers(): void {
  const store = usePlannerStore()
  const session = useSessionStore()
  const sync = useSyncStore()

  function onVisible(): void {
    if (document.visibilityState !== 'visible') return
    store.refreshNow()
    void sync.refresh()
  }
  function onFocus(): void {
    void sync.refresh()
  }
  function onOnline(): void {
    void sync.flush()
    // The flag may not have loaded yet (offline at start), and the key may have changed meanwhile.
    void session.loadOptions()
  }
  function onStorage(ev: StorageEvent): void {
    if (ev.storageArea !== localStorage) return
    void session.onStorage(ev.key)
    sync.onStorage(ev.key)
  }
  function onTick(): void {
    store.refreshNow()
    // Another device's changes arrive within a minute even in a tab that is never refocused.
    if (document.visibilityState === 'visible') void sync.refresh()
  }

  // The minute tick catches midnight in a tab that stays visible (e.g. a wall display);
  // visibilitychange catches it immediately when a backgrounded tab returns.
  let tick: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    window.addEventListener('storage', onStorage)
    tick = setInterval(onTick, 60_000)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onFocus)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('storage', onStorage)
    clearInterval(tick)
    sync.stop()
  })
}
