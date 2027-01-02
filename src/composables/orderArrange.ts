import { computed, nextTick, ref, shallowRef, watch, type Ref } from 'vue'
import { useListArrange } from '@/composables/listArrange'
import { arranged, placed, type OrderRow } from '@/lib/orderRows'
import type { OrderPlace } from '@/lib/programmeOrder'
import { ORDER_MOVED_ON, useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'

export interface OrderArrangeOptions {
  /** The list: each row a `[data-arrange-row]` with a RowGrip in it (`useListArrange`). */
  root: Readonly<Ref<HTMLElement | null>>
  /** A programme's name, or null's: a rest day's. */
  name: (tracker: string | null) => string
  /** The device asks for reduced motion: nothing slides. */
  reduced: () => boolean
}

/** The offer was saved, and the change to it wasn't. */
const STARTED_ONLY = 'The order has started, but your change wasn’t saved. Make it again.'
/** The offer was accepted as it was, with no change to make again, and had moved on by then. */
const STARTED_MOVED = 'The order has moved on. This is the newest one.'

type Places = (string | null)[]
const samePlaces = (
  a: readonly Pick<OrderPlace, 'tracker'>[],
  b: readonly Pick<OrderPlace, 'tracker'>[],
): boolean => a.length === b.length && a.every((r, i) => r.tracker === b[i]!.tracker)

/**
 * The order of the programmes as the Order tab arranges it (docs/specs/2027-01-01-programme-order.md
 * §4): its places moved by their grips and picked by their names, each change shown at once and
 * saved once. One that can't be saved goes back to what the server has, and `message` says why.
 * Before there is an order the places are the offer's, and the first change starts it.
 */
export function useOrderArrange(o: OrderArrangeOptions) {
  const store = useProgrammesStore()
  const sync = useSyncStore()

  /** The places as drawn: the server's, or with changes still being saved. */
  const rows = shallowRef<OrderRow[]>([])
  /** The places as the server last gave them, for their keys when a change is undone. */
  let given: OrderRow[] = []
  /** Why the last change wasn't saved. */
  const message = ref<{ tone: 'error' | 'info'; text: string } | null>(null)
  /** The changes still to send, oldest first. */
  const waiting: (Places | null)[] = []
  const saving = ref(false)

  const rowElements = () => [
    ...(o.root.value?.querySelectorAll<HTMLElement>('[data-arrange-row]') ?? []),
  ]
  /** The places of the order, none without one. */
  const standing = () => sync.order?.rows ?? []
  /** The day the order was worked out on. */
  const today = () => sync.order?.today ?? sync.today ?? ''

  /** What each key's place holds, or held: a row put back is named after the order has moved on. */
  const trackers = new Map<string, string | null>()
  let keys = 0
  function show(next: OrderRow[]): void {
    for (const r of next) trackers.set(r.key, r.tracker)
    rows.value = next
  }

  /**
   * Draw the server's order, or the one it offers. A place keeps its key while the places stay as
   * they are, so focus and a carried row stay on it. In another order they are new ones, which puts
   * a carried row back.
   */
  function adopt(): void {
    const from = (sync.order ?? sync.orderOffer)?.rows ?? []
    const same = [rows.value, given].find((was) => samePlaces(was, from))
    given = from.map((r, i) => ({ ...r, key: same?.[i]!.key ?? `p${++keys}` }))
    show(given)
  }
  watch(
    () => [sync.order, sync.orderOffer],
    () => {
      // The answer to one change isn't drawn over the next, still to be saved.
      if (!saving.value) adopt()
    },
    { immediate: true, flush: 'sync' },
  )

  /**
   * Vue moves a row's element to draw it elsewhere, which takes focus off it: put it back. In another
   * order the rows are new ones, and the same control in the same place has it.
   */
  watch(
    rows,
    async () => {
      const held = document.activeElement
      if (!(held instanceof HTMLElement) || !o.root.value?.contains(held)) return
      const at = rowElements().findIndex((row) => row.contains(held))
      const control = held.matches('select') ? 'select' : '[data-slot="row-grip"]'
      await nextTick()
      const now = held.isConnected ? held : rowElements()[at]?.querySelector<HTMLElement>(control)
      if (now && document.activeElement !== now) now.focus({ preventScroll: true })
    },
    { flush: 'pre' },
  )

  /**
   * Start the offer as it is. Its places go from this week's Monday and its rows from today, so a
   * change to the rows can only be made once it is the order. `ok` is whether the order then has
   * the rows shown.
   */
  async function start(): ReturnType<typeof store.saveOrder> {
    const offer = sync.orderOffer
    if (sync.order || !offer) return { ok: true }
    const res = await store.saveOrder([...offer.places])
    if (!res.ok || samePlaces(standing(), offer.rows)) return res
    return { ok: false, moved: true, message: ORDER_MOVED_ON }
  }

  /**
   * Save places, after any still being saved: each is made on the order the one before it left, and
   * one that fails takes those after it with it. The first starts the offer; null only does that.
   */
  async function save(places: Places | null): Promise<void> {
    waiting.push(places)
    if (saving.value) return
    saving.value = true
    message.value = null
    while (waiting.length) {
      const next = waiting.shift() ?? null
      const offered = !sync.order
      const started = await start()
      const res = started.ok && next ? await store.saveOrder(next) : started
      if (res.ok) continue
      waiting.length = 0
      let text = res.message
      if (!next && text === ORDER_MOVED_ON) text = STARTED_MOVED
      else if (offered && started.ok && !res.moved) text = STARTED_ONLY
      message.value = { tone: res.moved ? 'info' : 'error', text }
    }
    saving.value = false
    adopt()
  }

  /** Draws `next` at once, and saves `places` unless they are the same as now. */
  function change(places: Places, next: OrderRow[]): void {
    const changed = places.some((tracker, i) => tracker !== rows.value[i]!.tracker)
    show(next)
    if (changed) void save(places)
  }

  const arrange = useListArrange({
    root: o.root,
    order: () => rows.value.map((r) => r.key),
    name: (key) => o.name(trackers.get(key) ?? null),
    reduced: o.reduced,
    // The places go as they were put down: the server passes over a session already done itself.
    commit: (next) =>
      change(
        next.map((key) => trackers.get(key) ?? null),
        arranged(rows.value, next, today()),
      ),
  })

  /** Put `tracker`, or for null a rest day, in the place `key`. */
  function pick(key: string, tracker: string | null): void {
    change(
      rows.value.map((r) => (r.key === key ? tracker : r.tracker)),
      placed(rows.value, key, tracker, today()),
    )
  }

  /** The places as they stand on the page: a key's move is drawn before it is put down. */
  const drawn = computed(() =>
    arranged(rows.value, arrange.rows(), today(), arrange.carried.value !== null),
  )

  return { rows: drawn, arrange, pick, useOffer: () => save(null), saving, message }
}
