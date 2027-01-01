<script setup lang="ts">
import { computed, nextTick, useId, useTemplateRef } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useOrderArrange } from '@/composables/orderArrange'
import { dateKey, fromKey, mondayOf } from '@/lib/dates'
import { activitiesText, orderNotes, whenText, type OrderProgramme } from '@/lib/orderRows'
import type { OrderPlace } from '@/lib/programmeOrder'
import { trackerTint } from '@/lib/trackers'
import { cn } from '@/lib/utils'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import { GRIP_HELP, RowGrip } from '@/components/ui/row-grip'
import { META, NAME } from '@/components/programmes/styles'

const REST = 'Rest'

const store = useProgrammesStore()
const sync = useSyncStore()
const trackers = useTrackersStore()
const planner = usePlannerStore()
const helpId = useId()
const list = useTemplateRef<HTMLElement>('list')
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')

/** A programme's tracker's name. Its run's, for a tracker this device hasn't got. */
function nameOf(tracker: string | null): string {
  if (tracker === null) return REST
  return trackers.get(tracker)?.name ?? sync.runs[tracker]?.name ?? 'A programme'
}
/** The programmes that can have a place, in the trackers' order: each that hasn't ended. */
const programmes = computed<OrderProgramme[]>(() => {
  const at = new Map(trackers.ordered.map((t, i) => [t.id, i]))
  return Object.entries(sync.runs)
    .filter(([, run]) => run.status !== 'ended')
    .map(([id]) => ({ id, name: nameOf(id) }))
    .sort((a, b) => (at.get(a.id) ?? Infinity) - (at.get(b.id) ?? Infinity))
})

const order = useOrderArrange({ root: list, name: nameOf, reduced: () => reduced.value })
const { arrange, message, saving } = order
const { said, carried, lifted, shift } = arrange

/** The order is there to arrange. Without one, its rows are the offer's, to read. */
const own = computed(() => sync.order !== null)
const today = computed(() => dateKey(planner.now))

/** What a place's session is: its activities' names in the week it comes, or that it rests. */
function activitiesOf(row: OrderPlace): string {
  if (row.tracker === null) return ''
  if (!row.runs) return 'Rest day'
  const week = dateKey(mondayOf(fromKey(row.date ?? row.done ?? today.value)))
  const names = new Map(trackers.itemsOf(row.tracker, week).map((i) => [i.id, i.name]))
  return activitiesText(row.items.flatMap((id) => names.get(id) ?? []))
}
const shown = computed(() => {
  const offered = () => sync.orderOffer?.rows.map((r, i) => ({ ...r, key: `offer-${i}` })) ?? []
  return (own.value ? order.rows.value : offered()).map((row) => {
    const tracker = row.tracker === null ? undefined : trackers.get(row.tracker)
    const when = whenText(row, today.value)
    return {
      key: row.key,
      tracker: row.tracker,
      name: nameOf(row.tracker),
      tint: tracker && trackerTint(tracker),
      activities: activitiesOf(row),
      when,
      now: row.done === null && row.date === today.value,
      // A programme that has ended is only the choice of a place it still has.
      ended: row.tracker !== null && !programmes.value.some((p) => p.id === row.tracker),
    }
  })
})
const notes = computed(() =>
  orderNotes(shown.value, (sync.order ?? sync.orderOffer)?.goals ?? {}, programmes.value),
)

/** A row's move while a pointer drags: the carried one follows it, the others slide aside. */
function moveOf(key: string): { transform: string } | undefined {
  const dy = shift.value[key]
  return dy ? { transform: `translateY(${dy}px)` } : undefined
}

/** Start the order offered. Its button goes with it, so focus goes on to the first grip. */
async function useOffer(): Promise<void> {
  if (saving.value) return
  await order.save([...sync.orderOffer!.places])
  await nextTick()
  if (own.value) list.value?.querySelector<HTMLElement>('[data-slot="row-grip"]')?.focus()
}
</script>

<!--
  The Programmes page's Order tab (brand/design-system/project/components/OrderList, spec §4, mockup
  270101-programme-order, 1 A): the seven places that repeat, today's first, each moved by its grip
  and picked by its name, and saved as it is put down. The picker is a `<select>` laid over the name,
  so a phone shows its own. Before there is an order the rows are the one offered, to start. What
  the places don't match is said under the list.
-->
<template>
  <div data-testid="programmes-order">
    <template v-if="!programmes.length">
      <!-- Once the server has said what is running: until then there is nothing to say. -->
      <p v-if="sync.today !== null" :class="META" class="py-3.5" data-testid="order-none">
        No programme is running. Start one from the Library.
      </p>
    </template>
    <template v-else-if="!shown.length">
      <!-- A copy kept by a version without the order says nothing of it: wait for the server. -->
      <InlineMessage v-if="sync.fresh" tone="error" class="mt-2" data-testid="order-message"
        >The order couldn’t be read. Try again in a while.</InlineMessage
      >
    </template>
    <template v-else>
      <InlineMessage v-if="message" :tone="message.tone" class="my-2" data-testid="order-message">{{
        message.text
      }}</InlineMessage>
      <span :id="helpId" hidden>{{ GRIP_HELP }}</span>
      <ol
        ref="list"
        aria-label="Order"
        class="grid"
        :class="
          own
            ? 'grid-cols-[auto_fit-content(calc(var(--u)*380))_minmax(0,1fr)_auto] folded:grid-cols-[auto_minmax(0,1fr)_auto]'
            : 'grid-cols-[fit-content(calc(var(--u)*380))_minmax(0,1fr)_auto] folded:grid-cols-[minmax(0,1fr)_auto]'
        "
      >
        <li
          v-for="(row, i) in shown"
          :key="row.key"
          class="relative col-span-full grid min-h-[max(76px,calc(var(--u)*76))] grid-cols-subgrid items-center border-b border-line py-2 folded:min-h-20 folded:content-center"
          :class="[
            own &&
              arrange.held() === row.key &&
              'z-10 -mx-2 rounded-sm border-transparent bg-panel px-2 shadow-overlay outline-1 outline-line',
            lifted &&
              lifted !== row.key &&
              'motion-safe:transition-transform motion-safe:duration-160 motion-safe:ease-[cubic-bezier(0.2,0.7,0.2,1)]',
          ]"
          :style="moveOf(row.key)"
          data-testid="order-row"
          :data-arrange-row="own ? row.key : undefined"
          :data-held="own && arrange.held() === row.key ? '' : undefined"
        >
          <RowGrip
            v-if="own"
            class="mr-2 ml-[calc((var(--grip-icon)-var(--grip-box))/2)] disabled:cursor-not-allowed disabled:opacity-40 folded:mr-0.5"
            :class="row.activities ? 'folded:row-[1/3]' : 'folded:row-[1/2]'"
            :label="`Move ${row.name}`"
            :row="row.key"
            :help="helpId"
            :carried="carried === row.key"
            :disabled="store.offline"
          />
          <span
            :class="own ? 'folded:col-start-2' : 'folded:col-start-1'"
            class="relative mr-6 inline-flex min-h-11 items-center gap-2 justify-self-start rounded-sm outline-offset-2 outline-focus has-[select:focus-visible]:outline-2 folded:row-start-1 folded:mr-0 folded:py-1"
          >
            <span
              :class="
                cn(
                  NAME,
                  'min-w-0 wrap-anywhere text-ink',
                  row.tracker === null && 'font-normal',
                  row.tint && 'border-b-3 border-tracker',
                )
              "
              :style="row.tint ? { '--tracker': row.tint } : undefined"
              data-slot="order-name"
              >{{ row.name }}</span
            >
            <template v-if="own">
              <ChevronDown
                :size="18"
                :stroke-width="1.5"
                class="flex-none text-ink-secondary"
                :class="store.offline && 'opacity-40'"
                aria-hidden="true"
              />
              <select
                class="absolute inset-0 size-full cursor-pointer text-base opacity-0 disabled:cursor-not-allowed [&>option]:bg-panel [&>option]:text-ink"
                :aria-label="`Place ${i + 1}`"
                :value="row.tracker ?? ''"
                :disabled="store.offline"
                data-testid="order-pick"
                @change="order.pick(row.key, ($event.target as HTMLSelectElement).value || null)"
              >
                <option v-if="row.ended" :value="row.tracker!">{{ row.name }}</option>
                <option v-for="p in programmes" :key="p.id" :value="p.id">{{ p.name }}</option>
                <option value="">{{ REST }}</option>
              </select>
            </template>
          </span>
          <span
            :class="[META, own ? 'folded:col-[2/-1]' : 'folded:col-[1/-1]']"
            class="folded:row-start-2 folded:text-(length:--set-caption) folded:empty:hidden"
            data-testid="order-activities"
            >{{ row.activities }}</span
          >
          <span
            :class="
              cn(
                META,
                'pl-6 text-right whitespace-nowrap folded:row-start-1 folded:pl-3 folded:text-(length:--set-caption)',
                own ? 'folded:col-start-3' : 'folded:col-start-2',
                row.now && 'font-semibold text-ink',
              )
            "
            data-testid="order-when"
            >{{ row.when }}</span
          >
        </li>
      </ol>
      <div v-if="notes.length" class="mt-4 flex flex-col gap-1">
        <p
          v-for="(note, i) in notes"
          :key="i"
          class="body text-(length:--set-text) leading-[1.45] text-ink"
          data-testid="order-note"
        >
          {{ note }}
        </p>
      </div>
      <Button
        v-if="!own"
        variant="primary"
        class="mt-5"
        :disabled="store.offline"
        :aria-busy="saving || undefined"
        data-testid="order-use"
        @click="useOffer"
        >Use this order</Button
      >
    </template>
    <!-- A row's moves, said to a screen reader as they happen. -->
    <p class="sr-only" aria-live="polite" data-testid="order-said">{{ said }}</p>
  </div>
</template>
