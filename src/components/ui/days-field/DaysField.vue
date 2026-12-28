<script setup lang="ts">
import { useId, type HTMLAttributes } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { cn } from '@/lib/utils'
import { DAY_NAMES } from '@/lib/dates'
import { FULL_DAY_NAMES } from '@/lib/words'
import { WEEKDAYS, normaliseWeekdays, type Weekday } from '@/lib/storage'
import { useLabelColumn } from '@/lib/labelColumn'
import { dayButtonVariants } from '.'

const props = defineProps<{
  /** The visible label: "Recommended". */
  label: string
  /** One line under the days, never under the label beside them, tied to the group. */
  hint?: string
  /** Why the days can't be saved, in place of the hint. */
  error?: string
  /** Classes for the wrapper, for layout. */
  class?: HTMLAttributes['class']
}>()

/** The days chosen, in week order; any number of them, or none. */
const model = defineModel<readonly Weekday[]>({ required: true })

/** In a label column (the activity's page, K321): the label at the left; folded, over the days. */
const beside = useLabelColumn()

const labelId = useId()
const hintId = useId()

function onValue(value: unknown): void {
  model.value = normaliseWeekdays(value)
}
</script>

<!--
  Any of the week's days, each a toggle of its own (DaysField card, K417): an activity's
  recommended days, on its page and in the programme builder. Seven in one row, which narrows with
  a phone, and beside its label with the column, rather than wrap. A press adds the day or takes it away; the days come back in week order.
  Each shows three letters and is named by its full day, as hidden text: axe reads "Mon" beside an
  `aria-label` of "Monday" as a mismatch.
-->
<template>
  <div
    data-slot="days-field"
    :class="
      cn(
        'flex max-w-full',
        beside
          ? 'flex-row flex-wrap items-baseline gap-x-(--label-gap) gap-y-1'
          : 'flex-col items-start gap-1',
        props.class,
      )
    "
  >
    <span
      :id="labelId"
      class="label text-(length:--set-label) leading-[1.3] text-ink"
      :class="beside && 'shrink-0 grow-0 basis-(--label-col) folded:basis-full'"
      >{{ label }}</span
    >
    <!-- The days and their line move as one: beside the label, or under it where there is no room. -->
    <div
      :class="
        beside ? 'flex min-w-0 flex-[1_1_max(270px,calc(var(--u)*270))] flex-col gap-1' : 'contents'
      "
      data-slot="days-field-days"
    >
      <ToggleGroupRoot
        type="multiple"
        :model-value="[...model]"
        :aria-labelledby="labelId"
        :aria-describedby="error || hint ? hintId : undefined"
        class="grid w-full max-w-[max(344px,calc(var(--u)*344))] grid-cols-7 gap-[max(6px,calc(var(--u)*6))]"
        @update:model-value="onValue"
      >
        <ToggleGroupItem
          v-for="(day, i) in WEEKDAYS"
          :key="day"
          :value="day"
          :class="dayButtonVariants()"
          ><span aria-hidden="true">{{ DAY_NAMES[i] }}</span
          ><span class="sr-only">{{ FULL_DAY_NAMES[i] }}</span></ToggleGroupItem
        >
      </ToggleGroupRoot>
      <p
        v-if="error || hint"
        :id="hintId"
        class="caption text-(length:--set-caption) leading-[1.35]"
        :class="error ? 'text-error-ink' : 'text-ink-secondary'"
        data-slot="days-field-hint"
      >
        {{ error ?? hint }}
      </p>
    </div>
  </div>
</template>
