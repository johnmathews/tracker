<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { ChevronDown, ChevronUp } from '@lucide/vue'
import type { Day } from '@/stores/planner'
import type { MarkSet } from '@/lib/storage'
import type { Tracked } from '@/lib/tracker'
import type { GroupBlock } from '@/lib/rowOrder'
import type { GroupDay } from '@/lib/groupDay'
import { DayMarkDrawing, FILL_BUTTON, FILL_DRAWING } from '@/components/ui/day-mark'
import { RowGrip } from '@/components/ui/row-grip'
import { TitleField } from '@/components/ui/title-field'
import { groupNameFrom } from '@/lib/rowOrder'
import { GRIP, GROUP_NAME } from '@/composables/rowArrange'
import { CELL, todayAt } from '@/components/TrackerRow.vue'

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
  /** Edit plan (K282): the name is its field, and a new name renames the group. */
  naming?: boolean
  /** The group a drop just made (K282): its name field opens with the name selected. */
  fresh?: boolean
}>()
const emit = defineEmits<{
  /** Open the group, or fold it. */
  fold: []
  /**
   * A new name for the group (K282): trimmed, at most 40 characters, not the one it has. `follow`
   * names the control in the row (its `data-slot`) that focus goes to in the renamed group's row
   * once it is drawn: the heading's button after Enter, and the control Tab or a press moved to in
   * this row, which the rename takes away with the row. Null leaves focus where it is.
   */
  rename: [name: string, follow: string | null]
  /**
   * Out of the name's field by the keyboard (Enter saves, Escape puts the name back): focus goes
   * to the heading's button.
   */
  named: []
  /** The selected name of a group a drop just made is in front of the person now. */
  shown: []
}>()

/* ---- The name as its field in Edit plan (K282, TitleField card). ---- */

const field = useTemplateRef<InstanceType<typeof TitleField>>('field')
/** What the field says: the group's name, until it is typed in. */
const draft = ref(props.group.name)
watch(
  () => props.group.name,
  (name) => (draft.value = name),
)
/**
 * Saves a new name, else puts the old one back: empty, unchanged or the same once cut to 40.
 * Whether it renamed the group.
 */
function finish(save: boolean, follow: string | null = null): boolean {
  const name = groupNameFrom(draft.value)
  draft.value = props.group.name
  if (!save || !name || name === props.group.name) return false
  emit('rename', name, follow)
  return true
}
function onEnter(): void {
  // A rename sends focus to the new row's button itself; else the button is this row's.
  if (!finish(true, 'group-toggle')) emit('named')
}
function onEscape(): void {
  finish(false)
  emit('named')
}
/**
 * Focus leaving the name saves it. Focus that went to another control in this row (Tab to the
 * chevron or the grip) follows that control to the renamed group's row: the row is drawn again
 * under its new key, and the control it was on is gone.
 */
function onBlur(ev: FocusEvent): void {
  const to = ev.relatedTarget
  const slot =
    to instanceof HTMLElement && row.value?.contains(to)
      ? (to.closest<HTMLElement>('[data-slot]')?.dataset.slot ?? null)
      : null
  finish(true, slot)
}
// A group a drop just made: its name selected once it is drawn, the pointer's, so no ring.
watch(
  () => props.fresh && props.naming,
  (now) => {
    if (!now) return
    void nextTick(() => {
      field.value?.select(true)
      emit('shown')
    })
  },
  { immediate: true },
)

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
  if ((ev.target as Element).closest(`${GRIP}, ${GROUP_NAME}`)) return
  emit('fold')
}
onMounted(() => row.value?.addEventListener('click', onClick))
onBeforeUnmount(() => row.value?.removeEventListener('click', onClick))
</script>

<!--
  A group's heading row (GroupRow card, K277 to K280). Folded: the group's name in the row's name
  type with a chevron, its items' names under it in caption type and ink-secondary on the row's
  second line, each line cut to one (K340), and a DayMark box per day, the day's sets added up over its items in the pen of the day's best mark. The boxes
  are a summary, not controls: a press anywhere on the row opens the group, and never marks. Open:
  the name and the chevron alone, on a shorter line (max(48px, 56u)), and the items under it,
  indented with a rule (TrackerRow's `member`).
  The heading's button is its cell's widget in the grid's keys (Enter or Space opens it); the boxes
  are hidden from a screen reader, which reads the group's items in the button's name.
  In Edit plan the name is its field (K282, the TitleField's look in the row's name type), and the
  button holds the chevron alone. The field keeps its own place in the Tab order and its own keys,
  like the grip; a press on it edits and never folds.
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
      class="pt-(--grid-name-y) pr-1.5 pb-[calc(var(--grid-name-y)-1px)] pl-1.5 text-left align-middle font-normal focus-visible:-outline-offset-2 screen:flex screen:min-w-(--grid-name-w) screen:items-center screen:pr-[calc(var(--u)*12)] screen:pl-0 short:py-0"
      :class="[
        CELL.rule,
        grip && 'relative',
        open && 'screen:py-1',
        'folded:col-[1/-1] folded:row-(--line-row) folded:min-w-0 folded:border-0 folded:pt-(--grid-name-top) folded:pr-0 folded:pb-0.5',
        open && 'folded:border-b folded:pb-2.5',
      ]"
    >
      <!-- The heading takes the name column's width, which the group's name line sets with the
           rows' (K343); the activities' names under it take none of it. -->
      <div
        class="flex min-h-11 min-w-0 items-center gap-2 screen:grow folded:sticky folded:left-0 folded:min-h-0 folded:max-w-[calc(100vw-2*var(--screen-pad-x))]"
        :class="grip && 'folded:w-full'"
      >
        <!-- In Edit plan (K282): the name is its field, the chevron the button, which keeps its
             name, and the activities' names under them are the button's words, hidden here. -->
        <div
          v-if="naming"
          class="flex min-w-0 flex-col items-start gap-0.5 screen:grow screen:gap-0"
          :class="!open && 'screen:min-h-(--row-lines)'"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <TitleField
              ref="field"
              v-model="draft"
              :label="`Group name, ${group.name}`"
              class="min-w-0 text-(length:--fs-name) leading-tight font-semibold screen:leading-[1.2]"
              data-group-name
              data-testid="group-name-field"
              @enter="onEnter"
              @escape="onEscape"
              @blur="onBlur"
            />
            <button
              type="button"
              data-slot="group-toggle"
              data-testid="group-toggle"
              class="-m-[11px] grid size-11 flex-none cursor-pointer place-items-center rounded-sm"
              :aria-expanded="open"
              :aria-label="label"
            >
              <component
                :is="open ? ChevronUp : ChevronDown"
                :size="22"
                :stroke-width="1.5"
                aria-hidden="true"
                class="text-ink-secondary"
              />
            </button>
          </span>
          <span
            v-if="!open"
            aria-hidden="true"
            class="max-w-full text-[16px] leading-[22px] [overflow-wrap:anywhere] text-ink-secondary screen:h-(--row-note-lh) screen:self-stretch screen:truncate screen:leading-(--row-note-lh) screen:[contain:inline-size] short:hidden"
            data-testid="group-names"
            >{{ ' '
            }}<template v-for="(name, i) in names" :key="i"
              >{{ i ? ' ' : ''
              }}<span class="[&+&]:before:content-['·\00a0']">{{ name }}</span></template
            ></span
          >
        </div>
        <button
          v-else
          type="button"
          data-slot="group-toggle"
          data-testid="group-toggle"
          class="group/g flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-sm text-left screen:grow screen:gap-0"
          :class="!open && 'screen:min-h-(--row-lines)'"
          :aria-expanded="open"
          :aria-label="label"
        >
          <span class="flex max-w-full min-w-0 items-center gap-1.5 screen:h-(--row-name-lh)">
            <span
              class="min-w-0 text-(length:--fs-name) leading-tight font-semibold break-words text-ink decoration-2 underline-offset-3 group-hover/g:underline screen:truncate screen:leading-[1.2]"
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
            class="max-w-full text-[16px] leading-[22px] [overflow-wrap:anywhere] text-ink-secondary screen:h-(--row-note-lh) screen:self-stretch screen:truncate screen:leading-(--row-note-lh) screen:[contain:inline-size] short:hidden"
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
          class="absolute top-1/2 left-[max(calc(-1*var(--screen-pad-x)),calc(-44px-max(2px,(var(--screen-pad-x)-44px)/2)))] -mt-[22px] print:hidden folded:relative folded:top-auto folded:left-auto folded:my-[-12px] folded:mr-[-10px] folded:ml-auto folded:self-start"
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
        :data-today="day.isToday ? 'true' : undefined"
        data-testid="group-day"
        :data-count="summaries[i]?.count"
        :data-mark="summaries[i]?.mark"
      >
        <div
          v-if="summaries[i] !== undefined"
          class="relative mx-auto grid size-19 place-items-center screen:size-full"
        >
          <span class="relative grid size-16 place-items-center" :class="FILL_BUTTON">
            <!-- The number at the pill's size, as a counted day's (K342). -->
            <DayMarkDrawing
              :mark="summaries[i]?.mark ?? null"
              :count="summaries[i]?.count ?? 0"
              :set="markSet"
              :seed="`${group.key}|${day.key}`"
              chip-count
              :class="FILL_DRAWING"
            />
          </span>
        </div>
      </td>
    </template>
    <!-- Open, the heading's days are empty: one cell across them, and none on a phone. It holds
         today's place for today's border (K352), so the line runs on through it. -->
    <td
      v-else
      aria-hidden="true"
      :colspan="days.length"
      class="p-0 folded:hidden"
      :class="CELL.rule"
      :style="{ gridColumn: `span ${days.length}`, ...todayAt(days) }"
      :data-today="todayAt(days) ? 'true' : undefined"
    />
  </tr>
</template>
