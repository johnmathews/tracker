import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { useSessionStore } from '@/stores/session'
import { useEscapeBack } from '@/composables/escapeBack'
import { holdRing } from '@/composables/focusRing'
import { closeDialog, dialogForKey, dropPointerFocus, useShortcuts } from '@/composables/shortcuts'
import { openSidebarByKey, sidebarHasFocus, sidebarReturn } from '@/composables/sidebar'
import {
  ASK_HREF,
  CUSTOMISE_TRACKERS_HREF,
  NEW_TRACKER_HREF,
  PROGRAMMES_HREF,
  settingsHref,
  type Page,
} from '@/lib/routes'
import { shortcutList } from '@/lib/shortcutList'

/** Settings' Labs tab. */
const LABS = '#/settings/labs'
/** The pages Esc goes back from. */
const ESCAPE_BACK: readonly Page[] = [
  'settings',
  'profile',
  'ask',
  'new-tracker',
  'customise-trackers',
  'programmes',
  'programme',
  'builder',
  'work',
]

export interface AppKeysOptions {
  /** Signed in, with no link's screen in front. */
  signedIn: Readonly<Ref<boolean>>
  /** The page on screen, and whether the PageDialog is open over it. */
  page: Readonly<Ref<Page>>
  sheetOpen: Readonly<Ref<boolean>>
  goHome: () => void
  /** The Settings dialog, already open, goes to its Labs tab. */
  openLabs: () => void
}

/** The keys that work on every page and in every dialog. App calls it once. */
export function useAppKeys(o: AppKeysOptions) {
  const session = useSessionStore()
  const { signedIn, page, sheetOpen } = o

  // The keys of every page, signed in (K105, K399): B back, as the browser's own button does; H the
  // Today screen (K432); M and Q the sidebar; C Ask, T New tracker, R Customise trackers (K431), P
  // Programmes, S Settings, and L its Labs tab (K396). The week's own keys are AppNavbar's.
  // ? lists every shortcut (K383), on every page too.
  const shortcutsOpen = ref(false)
  /** Pressed with the sidebar open: focus goes back where the sidebar would have put it (K376). */
  let shortcutsReturn: HTMLElement | null = null
  function onShortcutsClosed(event: Event): void {
    const to = shortcutsReturn
    shortcutsReturn = null
    if (!to?.isConnected) return
    event.preventDefault()
    to.focus({ preventScroll: true })
  }
  const shortcuts = computed(() =>
    shortcutList({
      ask: session.ask === true,
      fullscreen: document.fullscreenEnabled === true,
      week: page.value === 'planner',
    }),
  )
  /** M and Q (K376): the sidebar, with focus off what a press left it on, so it never comes back. */
  function menuByKey(): boolean {
    dropPointerFocus()
    return openSidebarByKey()
  }
  /** Ask (K383), once the API answers questions; until then C does nothing. */
  function askByKey(): boolean {
    if (session.ask !== true) return false
    location.hash = ASK_HREF
    return true
  }
  function goTo(address: string): () => void {
    return () => {
      location.hash = address
    }
  }
  useShortcuts(() =>
    signedIn.value
      ? {
          b: () => history.back(),
          h: o.goHome,
          m: menuByKey,
          q: menuByKey,
          c: askByKey,
          t: goTo(NEW_TRACKER_HREF),
          r: goTo(CUSTOMISE_TRACKERS_HREF),
          p: goTo(PROGRAMMES_HREF),
          s: goTo(settingsHref()),
          l: goTo(LABS),
          '?': () => {
            shortcutsReturn = sidebarHasFocus() ? sidebarReturn() : null
            shortcutsOpen.value = true
          },
        }
      : {},
  )
  // In a dialog (K395): Q and X press its ×, as Esc closes it; L goes to Labs in the Settings dialog
  // (K396). The page's own shortcuts leave every key alone while one is open (K91).
  function onDialogKey(event: KeyboardEvent): void {
    const key = event.key.toLowerCase()
    if (key !== 'q' && key !== 'x' && key !== 'l') return
    const dialog = dialogForKey(event)
    if (!dialog) return
    if (key !== 'l') {
      if (!closeDialog(dialog)) return
      event.preventDefault()
      holdRing()
      return
    }
    const labs = dialog.querySelector<HTMLElement>('[data-testid="settings-tab-labs"]')
    if (!labs) return
    event.preventDefault()
    // As a press on the tab: its address takes the place of the open tab's (K119).
    o.openLabs()
    history.replaceState(history.state, '', LABS)
    labs.focus()
    holdRing()
  }
  onMounted(() => window.addEventListener('keydown', onDialogKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onDialogKey))
  // Esc goes back, as each page's own Back does (K323): from Settings, Profile, Ask, New tracker,
  // Customise trackers, Programmes, a programme's overview, the builder and a Work page, one step, with focus landing where that Back
  // leaves it. A nested page steps back one level, as its Back does: the builder and an overview
  // opened from Programmes go back there. The PageDialog closes on Esc itself (K319); the week and Edit plan keep their own Esc.
  useEscapeBack(() => signedIn.value && !sheetOpen.value && ESCAPE_BACK.includes(page.value))

  return { shortcutsOpen, shortcuts, onShortcutsClosed }
}
