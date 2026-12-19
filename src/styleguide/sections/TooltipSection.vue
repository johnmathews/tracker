<script setup lang="ts">
import { ref } from 'vue'
import { ArrowLeft, CalendarRange, MessageCircle, Plus, Printer, Settings } from '@lucide/vue'
import { BarAction } from '@/components/ui/bar-action'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip, TooltipGroup, tooltipVariants } from '@/components/ui/tooltip'

const bubble = tooltipVariants()
const note = ref('')
</script>

<!-- The card's tooltip (components/Tooltip/preview.html). The first two are live: hover or Tab to
     them, and Escape hides the bubble. The static bubbles beside them show it as drawn, since a
     live one needs the pointer or focus to appear. Then the bar's icons (K336), one group: after
     the first bubble, moving along them shows each next name at once. -->
<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-start gap-x-8 gap-y-6">
      <div class="flex flex-col items-start gap-1">
        <p class="caption text-ink-secondary">Live: hover or Tab (Esc hides)</p>
        <Tooltip text="Back to the week">
          <IconButton
            label="Back to the week"
            href="#sg-tooltip"
            class="text-ink-secondary hover:text-ink [&_svg]:size-6.5"
            data-testid="sg-tooltip-live"
            @click.prevent="note = 'Back to the week was pressed.'"
          >
            <ArrowLeft />
          </IconButton>
        </Tooltip>
        <p v-if="note" class="caption text-ink-secondary" role="status">{{ note }}</p>
      </div>
      <div class="flex flex-col items-start gap-1">
        <p class="caption text-ink-secondary">Live: a button</p>
        <Tooltip text="Add exercise" side="top">
          <IconButton label="Add exercise to Strength" class="text-ink-secondary hover:text-ink">
            <Plus />
          </IconButton>
        </Tooltip>
      </div>
      <div class="flex flex-col items-start gap-1">
        <p class="caption text-ink-secondary">Shown on hover</p>
        <IconButton label="Back to the week" class="bg-tile text-ink [&_svg]:size-6.5">
          <ArrowLeft />
        </IconButton>
        <span :class="bubble" data-testid="sg-tooltip-static">Back to the week</span>
      </div>
      <div class="flex flex-col items-start gap-1">
        <p class="caption text-ink-secondary">Shown on keyboard focus</p>
        <IconButton
          label="Back to the week"
          class="outline-2 outline-offset-2 outline-focus [&_svg]:size-6.5"
        >
          <ArrowLeft />
        </IconButton>
        <span :class="bubble">Back to the week</span>
      </div>
    </div>
    <div class="flex flex-col items-start gap-1 pb-10">
      <p class="caption text-ink-secondary">Live: the bar’s icons, one group (K336)</p>
      <TooltipGroup>
        <div class="flex gap-(--bar-gap)" data-testid="sg-tooltip-group">
          <BarAction label="Settings"><Settings /></BarAction>
          <BarAction label="Programmes"><CalendarRange /></BarAction>
          <BarAction label="Ask"><MessageCircle /></BarAction>
          <BarAction label="Print…"><Printer /></BarAction>
        </div>
      </TooltipGroup>
    </div>
  </div>
</template>
