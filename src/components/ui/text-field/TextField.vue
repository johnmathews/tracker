<script setup lang="ts">
import { computed, ref, useAttrs, useId, type HTMLAttributes } from 'vue'
import { cn, joinIds } from '@/lib/utils'
import { useLabelColumn } from '@/lib/labelColumn'
import { InlineMessage } from '@/components/ui/inline-message'
import { plainFieldClass, textFieldVariants } from '.'

// Every attribute but `class` (inputmode, autocomplete, name, type, required, data-*, …) belongs
// to the <input>, not the wrapper.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  /** Always visible: the thing and its unit only ("Weight in kg"). */
  label: string
  /** The input's id; one is generated when omitted. The hint and error ids derive from it. */
  id?: string
  /** Below the field in ink-secondary; an optional field says so here. */
  hint?: string
  /** What happened and what to do. Replaces the hint and marks the input invalid. */
  error?: string
  /** Marks the input invalid when the message lives elsewhere, such as one message for two
   * fields ("Wrong email or password…"); tie it with `aria-describedby`. */
  invalid?: boolean
  /** Classes for the wrapper, for layout. */
  class?: HTMLAttributes['class']
  /**
   * Plain words under the label, with no box, fill or border, as the page's title is (K262): the
   * activity page's fields. A click puts the cursor there; the keyboard keeps the focus ring.
   */
  plain?: boolean
}>()

const model = defineModel<string | number>()

/** In a label column (the activity's page, K321): the label at the left, the input beside it. */
const beside = useLabelColumn()

const attrs = useAttrs()
const generatedId = useId()
const inputId = computed(() => props.id ?? generatedId)
const hintId = computed(() => `${inputId.value}-hint`)
const errorId = computed(() => `${inputId.value}-error`)
/** A pointer put focus in a plain field: no ring (the cursor shows where it is). */
const byPointer = ref(false)
const describedBy = computed(() =>
  joinIds(
    attrs['aria-describedby'],
    props.error ? errorId.value : props.hint ? hintId.value : undefined,
  ),
)
</script>

<template>
  <div
    data-slot="text-field"
    :data-beside="beside ? '' : undefined"
    :class="
      cn(
        beside
          ? 'grid grid-cols-[var(--label-col)_minmax(0,1fr)] items-center gap-x-(--label-gap) gap-y-1'
          : 'flex flex-col gap-1',
        'has-disabled:opacity-40',
        props.class,
      )
    "
  >
    <label :for="inputId" class="label text-ink">{{ label }}</label>
    <input
      v-bind="$attrs"
      :id="inputId"
      v-model="model"
      data-slot="text-field-input"
      :data-plain="plain ? '' : undefined"
      :data-pointer="plain && byPointer ? '' : undefined"
      :class="plain ? plainFieldClass : textFieldVariants()"
      :aria-invalid="error || invalid ? 'true' : undefined"
      :aria-describedby="describedBy"
      @pointerdown="byPointer = true"
      @blur="byPointer = false"
    />
    <InlineMessage
      v-if="error"
      :id="errorId"
      tone="error"
      :class="beside ? 'col-start-2' : 'mt-1'"
      >{{ error }}</InlineMessage
    >
    <p
      v-else-if="hint"
      :id="hintId"
      class="caption text-ink-secondary"
      :class="beside && 'col-start-2'"
    >
      {{ hint }}
    </p>
  </div>
</template>
