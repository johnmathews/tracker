<!-- eslint-disable vue/multi-word-component-names -- the design system's name; it lives in components/ui/ -->
<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch, type HTMLAttributes } from 'vue'
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { Popover } from '@/components/ui/popover'
import { textLinkVariants } from '@/components/ui/text-link'
import { cn } from '@/lib/utils'
import type { FromDayOption, Words } from '@/lib/words'
import {
  fromDayChangeVariants,
  fromDayDotVariants,
  fromDayLineVariants,
  fromDayRowVariants,
} from '.'

const props = defineProps<{
  /**
   * The line's id, unique on the page; Change day is `<id>-change`, the rows' group `<id>-days`
   * and each row `<id>-day-<0–6>` (0 for Monday).
   */
  id: string
  /**
   * The words before Change day, the day strong: "Changes count from today, Wed 16 Dec."
   * (`fromDayLine`), or the change in force (`changeSentence`, K288).
   */
  words: Words
  /** The panel's rows, in order (`fromDayOptions`). */
  options: readonly FromDayOption[]
  class?: HTMLAttributes['class']
}>()

/** The day changes count from, 0 for Monday: set by a pick. */
const model = defineModel<number>({ required: true })

const open = ref(false)
/** The row checked in the panel: the day, until a pick. The arrow keys move it. */
const checked = ref(model.value)
/**
 * On open, the day's row is checked and takes focus, as a radio group's checked radio does. Reka's
 * focus scope would focus the group itself, the first thing that takes focus, before its rows
 * have joined the roving group, so focus would sit on the group.
 */
watch(open, async (on) => {
  if (!on) return
  checked.value = model.value
  await nextTick()
  requestAnimationFrame(() => document.getElementById(`${props.id}-day-${checked.value}`)?.focus())
})

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
/**
 * Whether an arrow key is down. The arrows move focus along the rows (Reka's roving focus), and a
 * row focused by an arrow is checked here, without picking it. Reka's own check (a click on the
 * row's focus while the key is down) never runs: its roving focus replaces the row's focus
 * listener. Should it run, its click comes while the key is down, so it is no pick either.
 */
let arrowed = false

/** The row an arrow focused is checked; the wrapper hears every row's focus as it bubbles. */
function onFocusin(event: FocusEvent): void {
  const day = (event.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day
  if (arrowed && day !== undefined) checked.value = Number(day)
}

/** A pick: the day takes effect, the panel closes and focus goes back to Change day. */
function pick(day: number): void {
  checked.value = day
  model.value = day
  open.value = false
}

function onSelect(day: number): void {
  if (!arrowed) pick(day)
}

/** Marks an arrow press before the row moves focus (the wrapper listens in the capture phase). */
function onKeydownCapture(event: KeyboardEvent): void {
  arrowed = ARROWS.includes(event.key)
}

/** Enter picks the focused row (Reka's radios leave Enter alone, as the ARIA pattern does). */
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter') return
  const day = (event.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day
  if (day === undefined) return
  event.preventDefault()
  pick(Number(day))
}

/**
 * The rows' keys and focus, heard on a plain wrapper with listeners of its own rather than Vue's:
 * Vue skips a listener for an event that a Vue listener closer to the target, or earlier in the
 * capture, already ran for, when both were attached at the same `Date.now()`, which is every time
 * under a fixed clock (the e2e tests'), and Reka's rows and the Popover handle these events first.
 */
const rows = useTemplateRef<HTMLElement>('rows')
watch(rows, (el, _, onCleanup) => {
  if (!el) return
  const up = () => (arrowed = false)
  el.addEventListener('keydown', onKeydownCapture, true)
  el.addEventListener('keydown', onKeydown)
  el.addEventListener('keyup', up)
  el.addEventListener('pointerdown', up)
  el.addEventListener('focusin', onFocusin)
  onCleanup(() => {
    el.removeEventListener('keydown', onKeydownCapture, true)
    el.removeEventListener('keydown', onKeydown)
    el.removeEventListener('keyup', up)
    el.removeEventListener('pointerdown', up)
    el.removeEventListener('focusin', onFocusin)
  })
})
</script>

<!--
  The day a plan change counts from (brand/design-system/project/components/FromDay, K286): one
  line in ink-secondary, the day strong in ink, then Change day, a TextLink's look on a button
  that opens a Popover titled "Count changes from" in label, with a radio row per day (Reka UI's
  RadioGroup). The arrow keys move and check; Space, Enter or a press picks, which closes the
  panel and returns focus to Change day; Escape or focus leaving closes it with the day as it was.
  A div, not a p: the panel renders in place, after its trigger.
-->
<template>
  <div :id="id" data-slot="from-day" :class="cn(fromDayLineVariants(), props.class)">
    <template v-for="(w, i) in words" :key="i"
      ><strong v-if="w.strong" class="font-semibold text-ink">{{ w.text }}</strong
      ><template v-else>{{ w.text }}</template></template
    >{{ ' '
    }}<Popover v-model:open="open" title="Count changes from" heading="label" align="start">
      <template #trigger>
        <button
          :id="`${id}-change`"
          type="button"
          data-slot="from-day-change"
          :class="cn(textLinkVariants(), fromDayChangeVariants())"
        >
          <span>Change day</span>
        </button>
      </template>
      <template #default="{ titleId }">
        <div ref="rows">
          <RadioGroupRoot
            :id="`${id}-days`"
            :model-value="checked"
            :aria-labelledby="titleId"
            orientation="vertical"
            class="flex flex-col"
            @update:model-value="(v) => (checked = Number(v))"
          >
            <RadioGroupItem
              v-for="option in options"
              :id="`${id}-day-${option.value}`"
              :key="option.value"
              :value="option.value"
              :data-day="option.value"
              data-slot="from-day-row"
              :class="fromDayRowVariants()"
              @select="onSelect(option.value)"
            >
              <span data-slot="from-day-dot" aria-hidden="true" :class="fromDayDotVariants()">
                <RadioGroupIndicator class="size-2 rounded-full bg-on-ink" />
              </span>
              <span
                >{{ option.label
                }}<span v-if="option.sub" data-slot="from-day-sub" class="text-ink-secondary">{{
                  option.sub
                }}</span></span
              >
            </RadioGroupItem>
          </RadioGroupRoot>
        </div>
      </template>
    </Popover>
  </div>
</template>
