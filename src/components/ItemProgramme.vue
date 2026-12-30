<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { Undo2 } from '@lucide/vue'
import { useAfterPress } from '@/composables/afterPress'
import { wholeOnly } from '@/composables/exerciseForm'
import type { BoxKey, ItemProgramme } from '@/composables/itemProgramme'
import { LEDE } from '@/lib/itemPage'
import { inMinutes, oftenText, unitAfter, boxValue, type Rise } from '@/lib/programmeEdit'
import { weekName, type Field } from '@/lib/programmes'
import PlanBox, { BOX_WIDTHS, type PlanBoxField } from '@/components/PlanBox.vue'
import PlanNumbers from '@/components/PlanNumbers.vue'
import { Button } from '@/components/ui/button'
import { FromDay } from '@/components/ui/from-day'
import { InlineMessage } from '@/components/ui/inline-message'
import { ProgrammeLede, type ActivityChart } from '@/components/ui/programme-chart'

const props = withDefaults(
  defineProps<{
    /** The activity's numbers and how they save (`useItemProgramme`). */
    programme: ItemProgramme
    /** The activity's line while it isn't running as planned (paused, ended, still to start). */
    lede: ActivityChart['lede'] | null
    /** An exercise's Weight; false for a mobility item, which has none (W8). */
    weighted?: boolean
    /** Prefix for the fields' ids, unique on the page. */
    idBase: string
    /** The page's content is under 440px wide (K348). */
    narrow?: boolean
  }>(),
  { weighted: true, narrow: false },
)

const OFFLINE =
  'Can’t reach the server, so the programme can’t change now. Try again when you’re online.'

const p = props.programme
const afterPress = useAfterPress()

/** The fields typed as whole numbers, as an ordinary activity's are (K269). */
const WHOLE: Field[] = ['sets', 'reps', 'duration', 'target']

function box(key: BoxKey, field: Field, more: Omit<Partial<PlanBoxField>, 'key'>): PlanBoxField {
  const whole = WHOLE.includes(field) && !inMinutes(field, p.style.value)
  const label = p.label(field)
  return {
    key,
    label,
    value: p.text(key),
    inputmode: whole ? 'numeric' : 'decimal',
    maxlength: '7',
    error: p.errors[key],
    width: BOX_WIDTHS.NUM,
    onInput: (ev) => {
      const input = ev.target as HTMLInputElement
      if (whole) input.value = wholeOnly(input.value)
      p.type(key, input.value)
    },
    onChange: () => afterPress(() => p.commit(key)),
    ...more,
  }
}

const numbers = computed(() =>
  p.fields.value.map((field) => {
    if (inMinutes(field, p.style.value))
      return box(field, field, { rowLabel: 'Time', unit: 'min', unitWords: 'in minutes' })
    if (field === 'distance')
      return box(field, field, {
        label: 'Distance in km',
        width: BOX_WIDTHS.TIMES,
        rowLabel: 'Distance',
        unit: 'km',
        unitWords: 'in km',
      })
    return box(field, field, field === 'target' ? { width: BOX_WIDTHS.TIMES } : {})
  }),
)
const kg = computed(() =>
  p.has('weight') ? box('weight', 'weight', { label: 'Weight in kg', unit: 'kg' }) : null,
)
const rises = computed(() =>
  p.rises.value.map((rise) => ({
    rise,
    label: p.label(rise.field),
    box: box(`up-${rise.field}`, rise.field, {
      label: `${p.label(rise.field)} increase`,
      inputmode: 'decimal',
      width: BOX_WIDTHS.DIGITS,
      onInput: (ev) => p.type(`up-${rise.field}`, (ev.target as HTMLInputElement).value),
    }),
    after: riseAfter(rise),
  })),
)
/** The words after an increase's box: "a week, up to 20", "kg a week", "% every 2 weeks". */
function riseAfter(rise: Rise): string {
  const unit = rise.how === 'rate' ? '% ' : unitAfter(rise.field).trimStart()
  const most =
    rise.max === null
      ? ''
      : `, up to ${boxValue(rise.field, rise.max, p.style.value)}${unitAfter(rise.field)}`
  return `${unit.trim()} ${oftenText(rise.every)}${most}`.trim()
}

/** "This week is a deload.": a week whose numbers aren't the plan's usual ones says so. */
const weekLabel = computed(() => {
  const week = p.week.value
  if (!week?.label) return null
  return `${week.current ? 'This week' : weekName(week)} is a ${week.label.toLowerCase()}.`
})
const LINE = 'flex min-h-(--set-control) items-center gap-x-(--label-gap)'
const LABEL = 'label flex-none basis-(--label-col) text-(length:--set-label) leading-[1.3] text-ink'
const WORDS = 'text-(length:--set-text) leading-normal text-ink'

/** Undo goes with its line, so focus goes on to Change day, which comes in its place. */
async function undo(): Promise<void> {
  p.undo()
  await p.settled()
  await nextTick()
  if (!p.saved.value) document.getElementById('item-from-day-change')?.focus()
}
</script>

<!--
  A programme activity's plan (ItemPage card, K505, K506; mockup 261230-today-and-activity-modal):
  This week's plan as an ordinary activity's page has it. Its numbers are in the same boxes, then
  its weight and sides, then Increase, a row for each number that goes up, then the days it is best
  done on (the slot) and the day changes count from. A number saves as its box is left; a line then
  says the weeks it made, with Undo, in the from line's place. Measure and Sides are the
  programme's own, so they are words. Where nothing can change (offline, a past week, an ended
  run), the plan is words, in the `words` slot.
-->
<template>
  <InlineMessage
    v-if="p.loadError.value && !p.run.value"
    tone="error"
    data-testid="programme-error"
    >{{ p.loadError.value }}</InlineMessage
  >
  <ProgrammeLede v-if="lede" :lede="lede" data-testid="programme-lede" />
  <p v-if="weekLabel" :class="LEDE" data-testid="programme-week-label">{{ weekLabel }}</p>
  <div
    v-if="p.editable.value"
    class="flex flex-col gap-(--item-line-gap,8px)"
    data-slot="plan-fields"
    data-testid="programme-plan"
  >
    <PlanNumbers :fields="numbers" :id-base="idBase" :narrow="narrow" />
    <!-- A run has no sets, amount or sides (K239): its measure says so. -->
    <div v-if="p.style.value.measure === 'run'" :class="LINE">
      <span :class="LABEL">Measure</span><span :class="WORDS">Run</span>
    </div>
    <div v-if="kg" class="flex flex-col gap-1">
      <div :class="LINE">
        <label :for="`${idBase}-weight`" :class="LABEL"
          >Weight<span class="sr-only"> in kg</span></label
        >
        <PlanBox :field="kg" :id-base="idBase" />
      </div>
      <InlineMessage v-if="kg.error" :id="`${idBase}-weight-error`" tone="error">{{
        kg.error
      }}</InlineMessage>
    </div>
    <div v-else-if="weighted" :class="LINE">
      <span :class="LABEL">Weight</span><span :class="WORDS">Bodyweight</span>
    </div>
    <div v-if="p.perSide.value" :class="LINE">
      <span :class="LABEL">Sides</span><span :class="WORDS">Each side</span>
    </div>
    <div
      v-if="rises.length"
      role="group"
      :aria-labelledby="`${idBase}-increase-label`"
      class="flex gap-x-(--label-gap)"
      :class="narrow ? 'flex-col gap-y-1' : 'items-start'"
      data-testid="plan-increase"
    >
      <span
        :id="`${idBase}-increase-label`"
        :class="[
          LABEL,
          !narrow && 'flex min-h-(--set-control) items-center',
          narrow && 'basis-auto',
        ]"
        >Increase</span
      >
      <div class="flex min-w-0 flex-col gap-2">
        <template v-for="{ rise, label, box: up, after } in rises" :key="rise.field">
          <div
            class="flex min-h-(--set-control) flex-wrap items-center gap-x-1.5"
            :class="WORDS"
            :data-testid="`plan-increase-${rise.field}`"
          >
            <span>{{ label }}</span>
            <span aria-hidden="true">{{ rise.by < 0 ? '' : '+' }}</span>
            <PlanBox :field="up" :id-base="idBase" named />
            <span>{{ after }}</span>
          </div>
          <InlineMessage v-if="up.error" :id="`${idBase}-${up.key}-error`" tone="error">{{
            up.error
          }}</InlineMessage>
        </template>
      </div>
    </div>
  </div>
  <slot v-else name="words" />
  <InlineMessage v-if="p.ending.value" tone="info" data-testid="programme-ending">{{
    p.ending.value
  }}</InlineMessage>
  <InlineMessage
    v-if="p.run.value && p.live.value && p.offline.value"
    tone="info"
    data-testid="activity-offline"
    >{{ OFFLINE }}</InlineMessage
  >
  <slot />
  <!-- What the last number did, said to a screen reader as it comes. -->
  <div role="status" class="empty:hidden" data-testid="plan-saved-status">
    <div
      v-if="p.saved.value"
      class="flex items-center justify-between gap-3 rounded-sm border border-line bg-panel py-2 pr-1 pl-3"
      data-testid="plan-saved"
    >
      <p class="min-w-0 text-(length:--set-text) leading-[1.45] text-ink">
        <b class="font-semibold">{{ p.saved.value.lead }}</b> {{ p.saved.value.rest }}
      </p>
      <Button
        variant="quiet"
        size="sm"
        class="flex-none"
        :disabled="p.offline.value || p.saving.value > 0"
        data-testid="plan-undo"
        @click="undo"
        ><Undo2 :stroke-width="1.5" />Undo</Button
      >
    </div>
  </div>
  <InlineMessage v-if="p.undoError.value" tone="error" data-testid="plan-undo-error">{{
    p.undoError.value
  }}</InlineMessage>
  <FromDay
    v-if="p.editable.value && !p.saved.value && p.fromDay.value !== null"
    id="item-from-day"
    :words="p.fromLine.value"
    :options="p.fromOptions.value"
    :model-value="p.fromDay.value"
    @update:model-value="p.pickDay"
  />
</template>
