import { nextTick, onMounted, ref, watch, type Ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useTrackersStore } from '@/stores/trackers'
import { trackerInView } from '@/composables/screenSprint'

/**
 * The tracker on show (screenInView, K115), by its id: the screen showing most of itself in the
 * window under the band or the bar, followed as the page scrolls, the window changes size and a
 * tracker comes or goes. Where no screen is laid out yet, the first tracker, or the one already
 * named while it is still in the week. The week band's Add and Work (W2) and Edit plan's bar's
 * Add and Delete tracker (K316) act on it.
 *
 * `show(id)` names it at once, where the app has just rested the page on its screen, before the
 * scroll event says so (focus coming back to the band's or the bar's Add, K104, K302).
 */
export function useTrackerOnShow(): { onShow: Ref<string | null>; show: (id: string) => void } {
  const trackers = useTrackersStore()
  const onShow = ref<string | null>(trackers.shown[0]?.id ?? null)

  function follow(): void {
    const seen = trackerInView()
    const ids = trackers.shown.map((t) => t.id)
    if (seen) onShow.value = seen
    else if (onShow.value === null || !ids.includes(onShow.value)) onShow.value = ids[0] ?? null
  }
  useEventListener(window, 'scroll', follow, { passive: true })
  useEventListener(window, 'resize', follow, { passive: true })
  onMounted(follow)
  // A tracker added or deleted moves the screens: read again once they are drawn.
  watch(
    () => trackers.shown.map((t) => t.id).join(),
    () => void nextTick(follow),
  )

  return {
    onShow,
    show(id: string): void {
      onShow.value = id
    },
  }
}
