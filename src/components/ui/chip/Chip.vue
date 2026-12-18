<!-- eslint-disable vue/multi-word-component-names -- the design system's name; it lives in components/ui/ -->
<script setup lang="ts">
import type { ChipPart } from '@/lib/trackerTypes'

defineProps<{
  /**
   * A changed week's chip (K287): its parts in order, each plain, the old value or the new one.
   * Without them the chip is its slot's words.
   */
  parts?: readonly ChipPart[]
  /** What a screen reader says for `parts`: "2 × 12, then 2 × 15 from Wednesday". */
  said?: string
  /**
   * A week row's chip (K342): on screen no fill and no side padding, at 400 on a 1.25 line, so it
   * sits on the name's baseline as plain words. Paper keeps the outlined chip.
   */
  inWeek?: boolean
}>()
</script>

<!--
  A small quiet tag under an exercise name (brand/design-system/project/components/Chip):
  "3 × 12", "8 each side", "16 kg". Label type in ink-secondary on a tile, radius-sm, no border;
  never the pen, never clickable. On paper the fill drops and a 1px rule outlines it.
  In a week row (`inWeek`, K342) the fill, the padding and the radius drop on screen, and the
  words are 400 on a 1.25 line, on the name's baseline.
  A changed week's chip (K287) draws "2 × 12 → 15 from Wed" for the eye, the old number in the
  chip's ink-secondary at 400 and the new in ink at 600, and says the change in words for a screen
  reader.
-->
<template>
  <span
    data-slot="chip"
    class="label inline-block rounded-sm bg-tile px-2 whitespace-nowrap text-ink-secondary tabular-nums print:border print:border-line"
    :class="
      inWeek &&
      'screen:rounded-none screen:bg-transparent screen:px-0 screen:leading-[1.25] screen:font-normal'
    "
  >
    <template v-if="parts"
      ><span aria-hidden="true"
        ><span
          v-for="(part, i) in parts"
          :key="i"
          :data-tone="part.tone"
          :class="
            part.tone === 'old'
              ? 'font-normal text-ink-secondary'
              : part.tone === 'new'
                ? 'font-semibold text-ink'
                : undefined
          "
          >{{ part.text }}</span
        ></span
      ><span class="sr-only">{{ said }}</span></template
    >
    <slot v-else />
  </span>
</template>
