<script setup lang="ts">
import { computed, inject, onMounted, useId, useTemplateRef } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useListArrange } from '@/composables/listArrange'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useTrackerLine } from '@/composables/trackerLine'
import { showsIn } from '@/lib/trackers'
import AppPageHead from '@/components/AppPageHead.vue'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import { GRIP_HELP, RowGrip } from '@/components/ui/row-grip'

const props = defineProps<{
  /** A style-guide example: it doesn't take focus as it arrives. */
  example?: boolean
}>()

const planner = usePlannerStore()
const trackers = useTrackersStore()
const lineOf = useTrackerLine()
/** The PageDialog it is in on a laptop, whose head holds the title. Folded, it is a page. */
const dialog = inject(PAGE_DIALOG, null)
const helpId = useId()
const list = useTemplateRef<HTMLElement>('list')
const heading = useTemplateRef<InstanceType<typeof AppPageHead>>('heading')
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')

const arrange = useListArrange({
  root: list,
  order: () => trackers.live.map((t) => t.id),
  name: (id) => trackers.get(id)?.name ?? '',
  reduced: () => reduced.value,
  commit: (ids) => trackers.arrangeTrackers(ids),
})
const { said, carried, lifted, shift } = arrange

const rows = computed(() =>
  arrange.rows().flatMap((id) => {
    const t = trackers.get(id)
    return t ? [{ id, name: t.name, line: lineOf(t) }] : []
  }),
)
/**
 * The tracker the app would open on in the order on show, a drag's included: the first that has
 * started. The tag stays with its place while a row passes over it.
 */
const opensFirst = computed(() => {
  const order = arrange.places()
  const started = (id: string) => {
    const t = trackers.get(id)
    return !!t && showsIn(t, planner.currentWeekKey)
  }
  return order.find(started) ?? null
})

/** A row's move while a pointer drags: the carried one follows it, the others slide aside. */
function moveOf(id: string): { transform: string } | undefined {
  const dy = shift.value[id]
  return dy ? { transform: `translateY(${dy}px)` } : undefined
}

// A page puts focus on its heading, so a screen reader starts at the top. In the dialog it goes to
// the first grip (PageDialog).
onMounted(() => {
  if (props.example || dialog) return
  document.documentElement.scrollTop = 0
  heading.value?.focus()
})
</script>

<!--
  Arrange trackers (brand/design-system/project/components/ArrangeTrackersPage, K431): the
  account's trackers in the week's order, each moved by its grip; the first is the one the app opens
  on. On a laptop it is the narrow PageDialog, whose head has the title; folded a page of its own
  under AppPageHead. A move is saved as its row is put down, so there is no Save.
-->
<template>
  <div
    class="flex flex-col"
    :class="!dialog && 'pb-[calc(var(--u)*64)]'"
    :data-page-column="dialog ? undefined : ''"
    data-slot="arrange-trackers-page"
    data-testid="arrange-trackers-page"
    data-noprint
  >
    <AppPageHead v-if="!dialog" ref="heading" title="Arrange trackers" />
    <p
      class="body mt-1 mb-[calc(var(--u)*16)] text-(length:--set-text) leading-normal text-ink-secondary"
      :class="!dialog && 'folded:text-center'"
      data-testid="arrange-trackers-lede"
    >
      {{
        rows.length ? 'The app opens on the first tracker.' : 'There are no trackers to arrange.'
      }}
    </p>
    <span :id="helpId" hidden>{{ GRIP_HELP }}</span>
    <ol ref="list" class="flex flex-col">
      <li
        v-for="t in rows"
        :key="t.id"
        class="relative flex min-h-[max(72px,calc(var(--u)*72))] items-center gap-2 border-b border-line py-2 pr-3 last:border-transparent"
        :class="[
          arrange.held() === t.id &&
            'z-10 rounded-sm border-transparent bg-panel shadow-overlay outline-1 outline-line',
          lifted &&
            lifted !== t.id &&
            'motion-safe:transition-transform motion-safe:duration-160 motion-safe:ease-[cubic-bezier(0.2,0.7,0.2,1)]',
        ]"
        :style="moveOf(t.id)"
        :data-arrange-row="t.id"
        :data-held="arrange.held() === t.id ? '' : undefined"
      >
        <RowGrip
          v-if="rows.length > 1"
          class="ml-[calc((var(--grip-icon)-var(--grip-box))/2)]"
          :label="`Move ${t.name}`"
          :row="t.id"
          :help="helpId"
          :carried="carried === t.id"
        />
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-(length:--set-text) leading-snug font-semibold break-words text-ink">{{
            t.name
          }}</span>
          <span class="text-(length:--set-caption) leading-snug text-ink-secondary">{{
            t.line
          }}</span>
        </span>
        <span
          v-if="opensFirst === t.id"
          class="label flex-none rounded-sm bg-tile px-2 py-0.5 text-[max(14px,calc(var(--u)*14.25))] leading-snug whitespace-nowrap text-ink folded:text-[calc(var(--n)*16)]"
          data-testid="opens-first"
          >Opens first</span
        >
      </li>
    </ol>
    <!-- A row's moves, said to a screen reader as they happen. -->
    <p class="sr-only" aria-live="polite" data-testid="arrange-trackers-said">{{ said }}</p>
  </div>
</template>
