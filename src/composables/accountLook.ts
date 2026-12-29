import { watchEffect, type Ref } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { SHORT } from '@/lib/folded'
import { isDark } from '@/lib/theme'

/**
 * The account's look on <html>, where main.css reads it, and what the device is, in the planner's
 * store. App calls it once.
 */
export function useAccountLook(): {
  /** The device asks for reduced motion. */
  reducedMotion: Readonly<Ref<boolean>>
  shortScreen: Readonly<Ref<boolean>>
} {
  const store = usePlannerStore()

  // matchMedia is missing in some environments (jsdom), so "System" falls back to light there.
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  watchEffect(() =>
    document.documentElement.classList.toggle('dark', isDark(store.theme, systemDark.value)),
  )
  // Rest days and Rest day colour (K218) on <html>, always there: Band and Green until the account's
  // are known. main.css maps `data-rest-colour` to the rest roles; the week reads `data-rest-look`.
  watchEffect(() => {
    document.documentElement.setAttribute('data-rest-look', store.restLook)
    document.documentElement.setAttribute('data-rest-colour', store.restColour)
  })
  // Settings › Labs › Today's highlight (K363; the setting's key is still `todayBorder`) on <html>,
  // as the rest days' are: `data-today-border` always, None until the account's is known, and
  // main.css fills today's day name with a colour, and draws nothing for None.
  watchEffect(() => {
    document.documentElement.setAttribute('data-today-border', store.todayBorder)
  })
  // Settings › Labs › Recommended days (K416) on <html> the same way: main.css points a recommended
  // box's border at the colour. None colours nothing, since the week then names no day (TrackerSection).
  watchEffect(() => {
    document.documentElement.setAttribute('data-recommended-colour', store.recommendedColour)
  })
  // Settings › Labs › Activity names and Sidebar text (K391) on <html>, each as a share of the size
  // the text had: main.css reads them on a laptop or desktop only.
  watchEffect(() => {
    document.documentElement.style.setProperty('--name-share', String(store.nameSize / 100))
    document.documentElement.style.setProperty('--side-share', String(store.sidebarSize / 100))
  })
  // Settings › Labs › Interface size (K410) on <html>, a share too: main.css multiplies the page's
  // unit, `--u`, by it on a laptop or desktop only.
  watchEffect(() => {
    document.documentElement.style.setProperty('--ui-share', String(store.uiSize / 100))
  })
  // How many days the view's columns hold (K243): 7, or 14 for Last 14 days. main.css divides the
  // width by it for the rows' tallest height and, in Edit plan, which shows the Mon–Sun week, for
  // the rows' and boxes' size, so they keep the view's (K281).
  watchEffect(() =>
    document.documentElement.style.setProperty('--view-days', String(store.windowLength ?? 7)),
  )
  // Whether the device asks for reduced motion: unpicked, the press animation is None then (K205).
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  watchEffect(() => {
    store.reducedMotion = reducedMotion.value
  })
  // A phone (K252): a touch screen with the week folded, upright under 600px wide or on its side
  // under 541px tall. Its days are one strip that scrolls sideways; a laptop, an iPad and a narrow
  // window keep the week or the window. On its side Last 14 days shows all fourteen (K251).
  const phone = useMediaQuery(
    '(pointer: coarse) and (orientation: portrait) and (width < 600px), (pointer: coarse) and (orientation: landscape) and (height <= 540px) and (width < 760px)',
  )
  const landscape = useMediaQuery('(orientation: landscape)')
  // A short screen (a phone on its side, main.css's `short:`): the bar stays out of sight in Edit plan
  // too, brought down by each tracker's week button, so Edit plan's rows have the view's screen
  // (K284, K295).
  const shortScreen = useMediaQuery(SHORT)
  watchEffect(() => {
    store.stripScreen = phone.value
    store.landscape = landscape.value
  })

  return { reducedMotion, shortScreen }
}
