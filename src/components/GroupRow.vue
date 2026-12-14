<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronDown, ChevronUp } from '@lucide/vue'
import type { Day } from '@/stores/planner'
import type { MarkSet } from '@/lib/storage'
import type { Tracked } from '@/lib/tracker'
import type { GroupBlock } from '@/lib/rowOrder'
import type { GroupDay } from '@/lib/groupDay'
import { DayMarkDrawing } from '@/components/ui/day-mark'
import { RowGrip } from '@/components/ui/row-grip'
import { GRIP } from '@/composables/rowArrange'
import { CELL } from '@/components/TrackerRow.vue'

const props = defineProps<{
  /** The row's place in the grid, 0 first: folded, it says which lines the row takes. */
  index: number
  group: GroupBlock<Tracked>
  /** Open (K279): its items show under it, and the heading drops its names and boxes. */
  open: boolean
  days: Day[]
  /**
   * The group's box on each day (K277, K278): the day's sets added up, in the best mark's pen;
   * null for an empty box, undefined for a day whose week plans none of its items (K244).
   */
  summaries: (GroupDay | null | undefined)[]
  markSet?: MarkSet
  /** The days' rest flags (K218): their cells carry the band (main.css, K224). */
  rest?: boolean[]
  /** The heading's grip in Edit plan (K276), which carries the whole group. */
  grip?: { row: string; help?: string; carried?: boolean }
}>()
const emit = defineEmits<{
  /** Open the group, or fold it. */
  fold: []
}>()

/**
 * "Push Ups: Push Ups, Sideways, Lizard, Diamond. A group of 4.": the words on show first, in their
 * order, so a voice command that says them names the button (WCAG 2.5.3).
 */
const label = computed(() => {
  const names = props.group.members.map((m) => m.name)
  return `${props.group.name}: ${names.join(', ')}. A group of ${names.length}.`
})
/**
 * The items' names, a space apart in the text and joined on screen by a CSS " · ": axe and a voice
 * command compare the words on show with the button's name, and a middle dot in the text is a word
 * to them that the name lacks (WCAG 2.5.3).
 */
const names = computed(() => props.group.members.map((m) => m.name))

/** Folded, the row's name line and box line (TrackerGrid's header is line 1). */
const lines = computed(() => ({
  '--line-row': 2 + 2 * props.index,
  '--box-row': 3 + 2 * props.index,
}))

// A press anywhere on the row opens the group or folds it, but never marks (K277); the grip is
// the grid's. The heading's button is the keyboard's way to it, so the row listens here.
const row = ref<HTMLTableRowElement | null>(null)
function onClick(ev: MouseEvent): void {
  if ((ev.target as Element).closest(GRIP)) return
  emit('fold')
}
onMounted(() => row.value?.addEventListener('click', onClick))
onBeforeUnmount(() => row.value?.removeEventListener('click', onClick))
</script>

<!--
  A group's heading row (GroupRow card, K277 to K280). Folded: the group's name in the row's name
  type with a chevron, its items' names under it in caption type and ink-secondary, and a DayMark
  box per day, the day's sets added up over its items in the pen of the day's best mark. The boxes
  are a summary, not controls: a press anywhere on the row opens the group, and never marks. Open:
  the name and the chevron alone, on a shorter line (max(48px, 56u)), and the items under it,
  indented with a rule (TrackerRow's `member`).
  The heading's button is its cell's widget in the grid's keys (Enter or Space opens it); the boxes
  are hidden from a screen reader, which reads the group's items in the button's name.
-->
<template>
  <tr
    ref="row"
    role="row"
    class="cursor-pointer border-b border-line screen:contents"
    :style="lines"
    :data-open="open ? '' : undefined"
    data-group-row
  >
    <th
      scope="row"
      role="rowheader"
      class="py-2 pr-1.5 pl-1.5 text-left align-middle font-normal focus-visible:-outline-offset-2 screen:flex screen:items-center screen:pl-0 short:py-0"
      :class="[
        CELL.rule,
        grip && 'relative',
        open && 'screen:py-1',
        'folded:col-[1/-1] folded:row-(--line-row) folded:border-0 folded:pt-[calc(var(--n)*10)] folded:pr-0 folded:pb-0.5',
        open && 'folded:border-b folded:pb-2.5',
      ]"
    >
      <div
        class="flex min-h-11 min-w-0 items-center gap-2 folded:sticky folded:left-0 folded:min-h-0 folded:max-w-[calc(100vw-2*var(--screen-pad-x))]"
        :class="grip && 'folded:w-full'"
      >
        <button
          type="button"
          data-slot="group-toggle"
          data-testid="group-toggle"
          class="group/g flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-sm text-left"
          :aria-expanded="open"
          :aria-label="label"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <span
              class="min-w-0 text-(length:--fs-name) leading-tight font-semibold break-words text-ink decoration-2 underline-offset-3 group-hover/g:underline"
              data-testid="group-name"
              >{{ group.name }}</span
            >
            <component
              :is="open ? ChevronUp : ChevronDown"
              :size="22"
              :stroke-width="1.5"
              aria-hidden="true"
              class="flex-none text-ink-secondary"
            />
          </span>
          <span
            v-if="!open"
            class="text-[16px] leading-[22px] [overflow-wrap:anywhere] text-ink-secondary short:hidden"
            data-testid="group-names"
            >{{ ' '
            }}<template v-for="(name, i) in names" :key="i"
              >{{ i ? ' ' : ''
              }}<span class="[&+&]:before:content-['·\00a0']">{{ name }}</span></template
            ></span
          >
        </button>
        <RowGrip
          v-if="grip"
          :row="grip.row"
          :label="`Move ${group.name}`"
          :help="grip.help"
          :carried="grip.carried"
          class="absolute top-1/2 left-[max(calc(-1*var(--screen-pad-x)),calc(-44px-max(2px,(var(--screen-pad-x)-44px)/2)))] -mt-[22px] print:hidden folded:relative folded:top-auto folded:left-auto folded:my-[-10px] folded:mr-[-10px] folded:ml-auto folded:self-start"
        />
      </div>
    </th>
    <template v-if="!open">
      <td
        v-for="(day, i) in days"
        :key="day.key"
        aria-hidden="true"
        class="p-0 align-middle screen:[container-type:size] folded:row-(--box-row) folded:h-(--grid-box-h)"
        :class="CELL.rule"
        :data-rest="rest?.[i] ? '' : undefined"
        :data-shade="day.shade ? '' : undefined"
        data-testid="group-day"
        :data-count="summaries[i]?.count"
        :data-mark="summaries[i]?.mark"
      >
        <div
          v-if="summaries[i] !== undefined"
          class="relative mx-auto grid size-19 place-items-center screen:size-full"
        >
          <span class="grid size-16 place-items-center screen:size-[min(86cqw,86cqh,128px)]">
            <DayMarkDrawing
              :mark="summaries[i]?.mark ?? null"
              :count="summaries[i]?.count ?? 0"
              :set="markSet"
              :seed="`${group.key}|${day.key}`"
              class="screen:size-[94%]"
            />
          </span>
        </div>
      </td>
    </template>
    <!-- Open, the heading's days are empty: one cell across them, and none on a phone. -->
    <td
      v-else
      aria-hidden="true"
      :colspan="days.length"
      class="p-0 folded:hidden"
      :class="CELL.rule"
      :style="{ gridColumn: `span ${days.length}` }"
    />
  </tr>
</template>
