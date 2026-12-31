import { watch, type Ref } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import {
  focusHeading,
  holdTracker,
  restOnScreen,
  restOnTracker,
  screenInView,
  screenTop,
  trackerInView,
} from '@/composables/screenSprint'
import { playEditBarMotion } from '@/lib/editBarMotion'
import { TODAY_SCREEN, screenHeadingId } from '@/lib/screens'
import { forgetViewRows, rememberViewRows } from '@/lib/viewRows'

export interface StaysOnShowOptions {
  /** The week's screens are on show, and Edit plan's. */
  screens: Readonly<Ref<boolean>>
  editScreens: Readonly<Ref<boolean>>
  /** The page under the bar, which eases down with it as Edit plan opens (K210). */
  page: Readonly<Ref<HTMLElement | null>>
  reducedMotion: Readonly<Ref<boolean>>
  shortScreen: Readonly<Ref<boolean>>
  /** The trackers took another order, with this one kept on show (null off the week). */
  reordered: (id: string | null) => void
}

/**
 * The tracker on show stays on show when what is around it changes: Edit plan opening or closing,
 * Today coming or going, another week, another order of the trackers, and a phone's strip resting
 * on other weeks. Each notes the screen just before the change (`flush: 'sync'`) and rests on it
 * once the new layout is drawn (`flush: 'post'`).
 */
export function useStaysOnShow(o: StaysOnShowOptions): void {
  const store = usePlannerStore()
  const trackers = useTrackersStore()
  const { screens, editScreens, page, reducedMotion, shortScreen } = o

  // Edit plan on or off keeps the tracker on show (K115): the bar docks or hides, so the same scroll
  // position would land partway into the tracker before. The screen is noted the moment the mode
  // flips, before anything re-renders, and the page rests on its top once the new layout is in.
  // Opening Edit plan also notes each tracker's row height in the view, which Edit plan keeps
  // (K281, src/lib/viewRows.ts).
  let onShow: HTMLElement | null = null
  // Where the tracker on show (or the page) sat on screen before the switch, for the bar's motion.
  let shownTop: number | null = null
  /** What the eye follows through the switch: the tracker on show's heading, or the page. */
  function shownMark(): HTMLElement | null {
    const screen = onShow?.isConnected ? onShow : null
    return screen?.querySelector<HTMLElement>('h2') ?? screen ?? page.value
  }
  watch(
    () => store.configMode,
    (entering) => {
      if (entering && document.documentElement.matches('.planner-screens')) rememberViewRows()
      else if (!entering) forgetViewRows()
      onShow = document.documentElement.matches('.planner-screens, .edit-screens')
        ? screenInView()
        : null
      shownTop = shownMark()?.getBoundingClientRect().top ?? null
    },
    { flush: 'sync' },
  )
  watch(
    () => store.configMode,
    (entering) => {
      // Opened from Today, which Edit plan leaves out: it opens on the first tracker (K432).
      if (entering && onShow && !onShow.isConnected)
        onShow = document.querySelector<HTMLElement>('[data-planner-screen]')
      if (onShow?.isConnected && screens.value !== editScreens.value) restOnScreen(onShow)
      // The bar eases in and out instead of jumping, and the page with it (K210): both play from
      // where they were before the switch to where the new layout and the rest above put them.
      const bar = document.querySelector<HTMLElement>('[data-slot="bar"]')
      const shown = shownMark()
      if (bar && page.value && shown && shownTop !== null) {
        playEditBarMotion({
          bar,
          page: page.value,
          entering,
          moved: shownTop - shown.getBoundingClientRect().top,
          reduced: reducedMotion.value,
          // On a short screen the bar stays out of sight in Edit plan too (K284).
          barStays: shortScreen.value,
        })
      }
      onShow = null
      shownTop = null
    },
    { flush: 'post' },
  )

  /** The tracker that takes the place of one these weeks don't show: the next, else the one before. */
  function standsFor(id: string): string {
    const { shown, ordered } = trackers
    if (shown.some((t) => t.id === id)) return id
    const at = ordered.findIndex((t) => t.id === id)
    const after = new Set(ordered.slice(at + 1).map((t) => t.id))
    return (shown.find((t) => after.has(t.id)) ?? shown.at(-1))?.id ?? id
  }
  /**
   * Rest on the screen that was on show; on the first tracker's once Today has gone (K432), and on
   * the next one's when a removed tracker has, coming back from a week it had (K510).
   */
  function restOnShown(id: string): void {
    restOnTracker(id === TODAY_SCREEN && trackers.todayShows ? id : standsFor(id))
  }
  // Today comes and goes with the days on show (K432), over the trackers: the tracker on show stays
  // where it was in the window. Focus in Today goes on to the first tracker's heading, not lost.
  // Edit plan, which leaves Today out, sees to its own place above: held here as well, the page would
  // go back to where Edit plan was scrolled, on to the next tracker.
  let heldScreen: HTMLElement | null = null
  let heldTop = 0
  let focusLeft = false
  watch(
    [() => trackers.todayShows, () => store.configMode],
    ([shows, editing], [showed, edited]) => {
      if (shows === showed) return
      heldScreen = editing === edited && screens.value ? screenInView() : null
      heldTop = heldScreen?.getBoundingClientRect().top ?? 0
      const today = document.querySelector(`[data-planner-screen][data-tracker="${TODAY_SCREEN}"]`)
      focusLeft = today?.contains(document.activeElement) ?? false
    },
    { flush: 'sync' },
  )
  watch(
    () => trackers.todayShows,
    () => {
      // To a place, not by an amount: where the page snaps, a scroll by even a fraction of a pixel
      // goes on to the next snap point that way, a whole screen off.
      if (heldScreen?.isConnected)
        window.scrollTo({
          top: window.scrollY + heldScreen.getBoundingClientRect().top - heldTop,
          behavior: 'auto',
        })
      else if (heldScreen) restOnShown(heldScreen.dataset.tracker ?? TODAY_SCREEN)
      heldScreen = null
      const first = trackers.shown[0]
      const heading = focusLeft && first && document.getElementById(screenHeadingId(first.id))
      if (heading) focusHeading(heading)
      focusLeft = false
    },
    { flush: 'post' },
  )
  // Another week keeps the tracker on show, its top under the band (K234): the band changes height
  // with "View current week" (K130) and the screens with the week's rows. Noted before the change,
  // rested on once the new week is drawn.
  let trackerOnShow: string | null = null
  watch(
    () => store.monday.getTime(),
    () => {
      trackerOnShow = screens.value || editScreens.value ? trackerInView() : null
    },
    { flush: 'sync' },
  )
  watch(
    () => store.monday.getTime(),
    () => {
      if (trackerOnShow) restOnShown(trackerOnShow)
    },
    { flush: 'post' },
  )
  // Another order of the trackers (Customise trackers over the week, K431, or a sync from another
  // device) keeps the tracker on show too, wherever it has moved to.
  let trackerKept: string | null = null
  watch(
    () => trackers.shown.map((t) => t.id),
    (now, before) => {
      const moved = now.length === before.length && now.some((id, i) => id !== before[i])
      if (!moved || !before.every((id) => now.includes(id))) return
      trackerKept ??= screens.value || editScreens.value ? trackerInView() : null
    },
    { flush: 'sync' },
  )
  watch(
    () => trackers.shown.map((t) => t.id).join(),
    () => {
      if (trackerKept) restOnTracker(trackerKept)
      o.reordered(trackerKept)
      trackerKept = null
    },
    { flush: 'post' },
  )
  // The same as a phone's strip rests on other weeks, whose rows can make a screen shorter (K389).
  let trackerRead: string | null = null
  /** Where its top stood in the window: a removed tracker's screen over it comes and goes (K510). */
  let readTop: number | null = null
  const stripRows = () => (store.strip ? store.rowWeeks.join() : null)
  watch(
    stripRows,
    (now, before) => {
      trackerRead = screens.value && now && before ? trackerInView() : null
      readTop = trackerRead ? screenTop(trackerRead) : null
    },
    { flush: 'sync' },
  )
  watch(
    stripRows,
    () => {
      if (!trackerRead) return
      // A removed tracker, read in a week it had, has no screen in one it hadn't (K510).
      if (trackerRead === TODAY_SCREEN || standsFor(trackerRead) === trackerRead)
        holdTracker(trackerRead, readTop)
      else restOnShown(trackerRead)
    },
    { flush: 'post' },
  )
  // With no tracker on show there is no strip to scroll, so the arrows move the days (K510).
  watch(
    () => store.stripMove.n,
    () => {
      if (store.strip && trackers.shown.length === 0) store.moveStrip(store.stripMove)
    },
  )
}
