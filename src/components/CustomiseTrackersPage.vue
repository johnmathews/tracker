<script setup lang="ts">
import { computed, inject, onMounted, useId, useTemplateRef } from 'vue'
import { useTrackersStore } from '@/stores/trackers'
import { useListArrange } from '@/composables/listArrange'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useTrackerLine } from '@/composables/trackerLine'
import { TRACKER_COLOURS, isTrackerColour, trackerTint } from '@/lib/trackers'
import AppPageHead from '@/components/AppPageHead.vue'
import { ColourSwatches, type ColourOption } from '@/components/ui/colour-swatches'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import { GRIP_HELP, RowGrip } from '@/components/ui/row-grip'

const props = defineProps<{
  /** A style-guide example: it doesn't take focus as it arrives. */
  example?: boolean
}>()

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

/** The swatches of a row (K435): None first, then the seven colours. */
const NONE = 'none'
const COLOURS: ColourOption[] = [
  { value: NONE, label: 'None' },
  ...TRACKER_COLOURS.map((colour) => ({
    value: colour,
    label: colour[0]!.toUpperCase() + colour.slice(1),
    tint: trackerTint({ colour }),
  })),
]
/** A pick is saved at once, as a move is. */
function pickColour(id: string, value: string): void {
  trackers.setColour(id, isTrackerColour(value) ? value : null)
}

const rows = computed(() =>
  arrange.rows().flatMap((id) => {
    const t = trackers.get(id)
    return t
      ? [{ id, name: t.name, line: lineOf(t), colour: t.colour ?? NONE, tint: trackerTint(t) }]
      : []
  }),
)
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
  Customise trackers (brand/design-system/project/components/CustomiseTrackersPage, K431): the
  account's trackers in the week's order, each moved by its grip, and each with a colour of its own
  (K435), picked from the swatches at the row's end, or folded under its name. On a laptop it is the
  narrow PageDialog, whose head has the title; folded a page of its own under AppPageHead. A move is
  saved as its row is put down and a colour as it is picked, so there is no Save.
-->
<template>
  <div
    class="flex flex-col"
    :class="!dialog && 'pb-[calc(var(--u)*64)]'"
    :data-page-column="dialog ? undefined : ''"
    data-slot="customise-trackers-page"
    data-testid="customise-trackers-page"
    data-noprint
  >
    <AppPageHead v-if="!dialog" ref="heading" title="Customise trackers" />
    <p
      class="body mt-1 mb-[calc(var(--u)*16)] text-(length:--set-text) leading-normal text-ink-secondary"
      :class="!dialog && 'folded:text-center'"
      data-testid="customise-trackers-lede"
    >
      {{
        rows.length
          ? 'Today comes first, then your trackers in this order.'
          : 'There are no trackers yet.'
      }}
    </p>
    <span :id="helpId" hidden>{{ GRIP_HELP }}</span>
    <ol ref="list" class="flex flex-col">
      <li
        v-for="t in rows"
        :key="t.id"
        class="relative flex min-h-[max(72px,calc(var(--u)*72))] items-center gap-2 border-b border-line py-2 pr-3 last:border-transparent folded:flex-wrap folded:gap-y-0 folded:pr-0"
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
          <span class="text-(length:--set-text) leading-snug font-semibold break-words text-ink"
            ><span
              :class="t.tint && 'border-b-3 border-tracker'"
              :style="t.tint ? { '--tracker': t.tint } : undefined"
              data-slot="arrange-name"
              >{{ t.name }}</span
            ></span
          >
          <span class="text-(length:--set-caption) leading-snug text-ink-secondary">{{
            t.line
          }}</span>
        </span>
        <ColourSwatches
          class="folded:basis-full"
          :label="`Colour for ${t.name}`"
          :options="COLOURS"
          :model-value="t.colour"
          @update:model-value="(value) => pickColour(t.id, value)"
        />
      </li>
    </ol>
    <!-- A row's moves, said to a screen reader as they happen. -->
    <p class="sr-only" aria-live="polite" data-testid="customise-trackers-said">{{ said }}</p>
  </div>
</template>
