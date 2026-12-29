import { computed, nextTick, onMounted, watch, type Ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useTrackersStore } from '@/stores/trackers'
import { TODAY_SCREEN } from '@/lib/screens'
import { currentTracker, followCurrent, showTracker } from '@/composables/screenSprint'

/**
 * The tracker on show, by its id: the current tracker (K356), the one shown alone on the week's
 * screens. At rest it is the screen showing most of itself in the window under the band or the bar
 * (screenInView, K115), followed as the page scrolls, the window changes size and a tracker comes
 * or goes; a move the script makes names the tracker it goes to as it starts, and a finger's pull
 * the one it would move on to, once it has gone far enough to (K356). Where no screen is
 * laid out yet, the first screen (Today while it shows), or the one already named while it is still
 * in the week. The
 * week band's name, Add and Work (W2) and Edit plan's bar's Add and Delete tracker (K316) act on
 * it. Every caller shares it.
 *
 * On the Today screen (K432) no tracker is on show: `onShow` is null, and `screen` is Today's id.
 *
 * `show(id)` names it at once, where the app has just rested the page on its screen, before the
 * scroll event says so (focus coming back to the band's or the bar's Add, K104, K302).
 */
export function useTrackerOnShow(): {
  onShow: Readonly<Ref<string | null>>
  /** The screen on show, by its id: the tracker's, or Today's (`TODAY_SCREEN`). */
  screen: Readonly<Ref<string | null>>
  show: (id: string) => void
} {
  const trackers = useTrackersStore()
  const screen = computed(() => {
    const ids = trackers.screenIds
    const id = currentTracker.value
    return id !== null && ids.includes(id) ? id : (ids[0] ?? null)
  })
  const onShow = computed(() => (screen.value === TODAY_SCREEN ? null : screen.value))

  useEventListener(window, 'scroll', followCurrent, { passive: true })
  useEventListener(window, 'resize', followCurrent, { passive: true })
  onMounted(followCurrent)
  // A tracker added or deleted moves the screens: read again once they are drawn.
  watch(
    () => trackers.screenIds.join(),
    () => void nextTick(followCurrent),
  )

  return { onShow, screen, show: showTracker }
}
