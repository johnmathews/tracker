<script setup lang="ts">
import { ref } from 'vue'
import {
  CalendarRange,
  CircleUserRound,
  LayersPlus,
  Maximize,
  MessageCircle,
  Pencil,
  Printer,
  SlidersHorizontal,
  Trash2,
} from '@lucide/vue'
import { BarAction } from '@/components/ui/bar-action'
import { TooltipGroup } from '@/components/ui/tooltip'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

const editing = ref(true)
</script>

<!-- Kept in the system, unused in the app since K373: the Sidebar holds the Header's actions.
     The card's rows (components/BarAction/preview.html), in its names and icons: icons only, each
     name in a Tooltip (hover or Tab to one), and with Names under the icons (K336). -->
<template>
  <div class="flex flex-col gap-8">
    <ExampleGroup title="Icons only (hover or Tab for the name)">
      <StateExample state="Default">
        <BarAction id="sg-bar-action-default" label="Settings"><SlidersHorizontal /></BarAction>
      </StateExample>
      <StateExample state="Focus (Tab to it)">
        <BarAction id="sg-bar-action-focus" label="Print…"><Printer /></BarAction>
      </StateExample>
      <StateExample state="Toggle, off">
        <BarAction id="sg-bar-action-toggle-off" label="Edit plan" :pressed="false"
          ><Pencil
        /></BarAction>
      </StateExample>
      <StateExample state="Toggle, on (press it)">
        <BarAction
          id="sg-bar-action-toggle-on"
          label="Edit plan"
          :pressed="editing"
          @click="editing = !editing"
          ><Pencil
        /></BarAction>
      </StateExample>
    </ExampleGroup>
    <!-- Edit plan's bar until K373 (K316, K336, K351): three groups, --bar-group-gap apart, the icons in each
         --bar-gap apart: Add tracker (layers-plus, K362) and the tracker on show's Delete tracker, which asks first;
         Programmes and Ask; Settings, Print…, Full screen and Profile. One TooltipGroup, so
         moving along them shows each next name at once. -->
    <ExampleGroup title="Edit plan’s bar as it was until K373, for the tracker on show">
      <TooltipGroup>
        <div class="flex flex-wrap gap-x-(--bar-group-gap) gap-y-1">
          <div data-slot="bar-group" class="flex gap-x-(--bar-gap)">
            <BarAction label="Add tracker"><LayersPlus /></BarAction>
            <BarAction
              id="sg-bar-action-delete"
              label="Delete tracker"
              aria-label="Delete tracker, Strength"
              ><Trash2
            /></BarAction>
          </div>
          <div data-slot="bar-group" class="flex gap-x-(--bar-gap)">
            <BarAction label="Programmes"><CalendarRange /></BarAction>
            <BarAction label="Ask"><MessageCircle /></BarAction>
          </div>
          <div data-slot="bar-group" class="flex gap-x-(--bar-gap)">
            <BarAction label="Settings"><SlidersHorizontal /></BarAction>
            <BarAction label="Print…"><Printer /></BarAction>
            <BarAction label="Full screen"><Maximize /></BarAction>
            <BarAction label="Profile"><CircleUserRound /></BarAction>
          </div>
        </div>
      </TooltipGroup>
    </ExampleGroup>
    <!-- Settings › Labs › Names under the icons: each a tile, the icon over its name, no Tooltip. -->
    <ExampleGroup title="Names under the icons (Settings › Labs)">
      <div class="flex flex-wrap items-stretch gap-x-(--bar-group-gap) gap-y-1">
        <div data-slot="bar-group" class="flex items-stretch gap-x-(--bar-gap)">
          <BarAction id="sg-bar-action-named" named label="Add tracker"><LayersPlus /></BarAction>
          <BarAction named label="Delete tracker" aria-label="Delete tracker, Strength"
            ><Trash2
          /></BarAction>
        </div>
        <div data-slot="bar-group" class="flex items-stretch gap-x-(--bar-gap)">
          <BarAction named label="Programmes"><CalendarRange /></BarAction>
          <BarAction named label="Ask"><MessageCircle /></BarAction>
        </div>
        <div data-slot="bar-group" class="flex items-stretch gap-x-(--bar-gap)">
          <BarAction named label="Settings"><SlidersHorizontal /></BarAction>
          <BarAction named label="Print…"><Printer /></BarAction>
          <BarAction named label="Full screen"><Maximize /></BarAction>
          <BarAction named label="Profile"><CircleUserRound /></BarAction>
        </div>
      </div>
    </ExampleGroup>
  </div>
</template>
