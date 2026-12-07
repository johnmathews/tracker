import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { isEmptySpace } from '@/composables/barReveal'

/**
 * The tracker whose blank-space Add opened the new item page. Its screen shows Add again when the
 * week comes back, so App can put focus on it, ready for the next (K104, K236).
 */
let reopenFor: string | null = null

/** The blank-space Add was pressed: show it again on that tracker's screen when the week returns. */
export function rememberBlankAdd(tracker: string): void {
  reopenFor = tracker
}

/**
 * Add from the blank space under a tracker's last row (K236). A press on empty space (K193)
 * below the screen's grid shows Add; a press anywhere else, a wheel or a finger scrolling, or Esc
 * hides it. A scroll the page makes itself, such as resting on the screen, leaves it.
 *
 * The space is what lies under the grid. A screen that fits the window keeps its height: the
 * button takes room only while it shows. A screen taller than the window (`tall`) gets a row of
 * space at its foot, so a long list keeps one; it scrolls already, so the row changes nothing
 * else. `tall` is measured without that row (`[data-slot="blank-space"]`), so adding it never
 * makes a screen tall.
 *
 * `screen` is the tracker's section, whose clicks it listens to while `enabled` says so; `shown`
 * says whether Add shows. Hide it yourself when the week or Edit plan changes. It is a pointer's
 * shortcut only: the keyboard has E then A (K109), so the section gets no key handler.
 */
export function useBlankSpaceAdd(
  screen: Readonly<Ref<HTMLElement | null>>,
  tracker: () => string,
  enabled: () => boolean,
): { shown: Ref<boolean>; tall: Ref<boolean> } {
  const shown = ref(reopenFor !== null && reopenFor === tracker())
  const tall = ref(false)
  let observer: ResizeObserver | undefined

  /** Taller than the screen's least height (the window under the band), less the space's row. */
  function measure(): void {
    const el = screen.value
    if (!el) return
    const space = el.querySelector<HTMLElement>('[data-slot="blank-space"]')?.offsetHeight ?? 0
    const least = parseFloat(getComputedStyle(el).minHeight) || 0
    tall.value = least > 0 && el.offsetHeight - space > least + 1
  }
  /** The click that showed Add, which the document's listener must not take for a press elsewhere. */
  let showing: Event | null = null

  onMounted(() => {
    if (shown.value) reopenFor = null
    const el = screen.value
    if (!el) return
    el.addEventListener('click', onScreenClick)
    // jsdom has no ResizeObserver; every browser the app supports has.
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(measure)
      observer.observe(el)
    }
  })

  function onScreenClick(ev: MouseEvent): void {
    if (!enabled() || !isEmptySpace(ev.target)) return
    const grid = screen.value?.querySelector('[role="grid"]')
    if (!grid || ev.clientY <= grid.getBoundingClientRect().bottom) return
    showing = ev
    shown.value = true
  }

  const hide = (): void => {
    shown.value = false
  }
  function onDocumentClick(ev: MouseEvent): void {
    if (ev !== showing) hide()
  }
  function onKey(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') hide()
  }

  const listen = (on: boolean): void => {
    if (on) {
      document.addEventListener('click', onDocumentClick)
      document.addEventListener('keydown', onKey)
      window.addEventListener('wheel', hide, { passive: true })
      window.addEventListener('touchmove', hide, { passive: true })
    } else {
      document.removeEventListener('click', onDocumentClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', hide)
      window.removeEventListener('touchmove', hide)
    }
  }
  watch(shown, listen, { immediate: true })
  onBeforeUnmount(() => {
    listen(false)
    observer?.disconnect()
    screen.value?.removeEventListener('click', onScreenClick)
  })

  return { shown, tall }
}
