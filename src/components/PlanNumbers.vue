<script setup lang="ts">
import PlanBox, { type PlanBoxField } from '@/components/PlanBox.vue'
import { InlineMessage } from '@/components/ui/inline-message'

withDefaults(
  defineProps<{
    fields: readonly PlanBoxField[]
    /** Prefix for the fields' ids, unique on the page. */
    idBase: string
    /** The page's content is under 440px wide (K348): rows, each label beside a short box. */
    narrow?: boolean
  }>(),
  { narrow: false },
)
</script>

<!--
  A plan's numbers as separate boxes, for an ordinary activity (PlanFields) and a programme's
  (ItemProgramme) alike (K505), with what is wrong with one under them.
-->
<template>
  <!-- A narrow page (K348): a row to each number, its label in the label column, a 96px box
       beside it with its unit inside, 8px apart so the boxes' touch areas meet (K349). -->
  <div
    v-if="narrow"
    :id="`${idBase}-plan-rows`"
    class="flex flex-col gap-2"
    data-slot="plan-rows"
    data-testid="plan-rows"
  >
    <div
      v-for="col in fields"
      :key="col.key"
      class="grid grid-cols-[var(--label-col)_max(96px,calc(var(--u)*96))] items-center gap-x-(--label-gap)"
      :class="col.disabled && 'opacity-40'"
      data-slot="plan-row"
      :data-testid="`plan-row-${col.key}`"
    >
      <label
        :id="`${idBase}-${col.key}-label`"
        :for="`${idBase}-${col.key}`"
        class="label text-(length:--set-label) leading-[1.3] text-ink"
        data-slot="plan-row-label"
        >{{ col.rowLabel ?? col.label
        }}<span v-if="col.unitWords" class="sr-only">{{ ` ${col.unitWords}` }}</span></label
      >
      <PlanBox :field="col" :id-base="idBase" row />
    </div>
  </div>
  <!-- A wide page (K406, mockup 261223-calm-activity-modal, Q2 B): each number its own box with
       its label over it, drawn as In kg's box is. -->
  <div
    v-else
    class="flex flex-wrap items-start gap-x-[max(16px,calc(var(--u)*16))] gap-y-2"
    data-slot="plan-boxes"
    data-testid="plan-boxes"
  >
    <div
      v-for="col in fields"
      :key="col.key"
      class="flex flex-col gap-1"
      :class="col.disabled && 'opacity-40'"
      data-slot="plan-box-field"
      :data-testid="`plan-box-${col.key}`"
    >
      <label
        :id="`${idBase}-${col.key}-label`"
        :for="`${idBase}-${col.key}`"
        class="label text-(length:--set-label) leading-[1.3] font-semibold whitespace-nowrap text-ink"
        data-slot="plan-box-label"
        >{{ col.label }}</label
      >
      <PlanBox :field="col" :id-base="idBase" />
    </div>
  </div>
  <template v-for="col in fields" :key="col.key">
    <InlineMessage v-if="col.error" :id="`${idBase}-${col.key}-error`" tone="error">{{
      col.error
    }}</InlineMessage>
  </template>
</template>
