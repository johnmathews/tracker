import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useProgrammesStore } from '@/stores/programmes'

/**
 * A programme landing in the library (K174): one copied on the Programmes page, or one the builder
 * just saved. Its row comes into sight with focus on its name and a tile under it, which fades.
 */
export function useProgrammeLanding(o: {
  root: Readonly<Ref<HTMLElement | null>>
  openLibrary: () => void
}) {
  const store = useProgrammesStore()

  /** The copy just made, landing in the library (K174): its row holds a tile, then lets it fade. */
  const landing = ref<{ id: string; settled: boolean } | null>(null)
  let landingTimers: ReturnType<typeof setTimeout>[] = []
  /** How long the tile holds, then how long it fades (K174, option A). */
  const LAND_HOLD = 1500
  const LAND_FADE = 600

  /**
   * Library opens and the row `copyId` lands there, first in the list (K174): a copy made here, or
   * a programme the builder just saved (the store's `landing`, W5 to W7).
   */
  async function landOn(copyId: string): Promise<void> {
    // The copy lands in Library, so that tab opens (K177).
    o.openLibrary()
    for (const t of landingTimers) clearTimeout(t)
    landing.value = { id: copyId, settled: false }
    await nextTick()
    // After the dialog's own focus return, which waits a task.
    await new Promise((resolve) => setTimeout(resolve, 0))
    const row = o.root.value?.querySelector<HTMLElement>(`[data-programme="${copyId}"]`)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    row?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    row?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    landingTimers = [
      setTimeout(() => {
        if (landing.value?.id === copyId) landing.value = { id: copyId, settled: true }
      }, LAND_HOLD),
      setTimeout(() => {
        if (landing.value?.id === copyId) landing.value = null
      }, LAND_HOLD + LAND_FADE),
    ]
  }

  // A save in the builder leaves the programme's id in the store; once the library has it, the row
  // lands, and the id is spent so a later visit doesn't land again.
  watch(
    () => [store.landing, store.library] as const,
    ([id, library]) => {
      if (!id || !library) return
      store.landing = null
      void landOn(id)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    for (const t of landingTimers) clearTimeout(t)
  })

  return { landing, landOn }
}
