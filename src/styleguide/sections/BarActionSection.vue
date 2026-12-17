<script setup lang="ts">
import { ref } from 'vue'
import { Maximize, MessageCircle, Pencil, Plus, Printer, Settings, Trash2 } from '@lucide/vue'
import { BarAction } from '@/components/ui/bar-action'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

const editing = ref(true)
</script>

<!-- The card's rows (components/BarAction/preview.html), in its names and icons. -->
<template>
  <div class="flex flex-col gap-8">
    <ExampleGroup title="States">
      <StateExample state="Default">
        <BarAction id="sg-bar-action-default" label="Settings"><Settings /></BarAction>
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
    <!-- Edit plan's bar (K316): Add tracker, then the tracker on show's Add, its shown name the
         kind's and its accessible name the tracker's, then its Delete tracker, which asks first. -->
    <ExampleGroup title="In Edit plan, for the tracker on show">
      <div class="flex flex-wrap gap-(--bar-gap)">
        <BarAction label="Add tracker"><Plus /></BarAction>
        <BarAction id="sg-bar-action-add" label="Add exercise" aria-label="Add exercise to Strength"
          ><Plus
        /></BarAction>
        <BarAction
          id="sg-bar-action-delete"
          label="Delete tracker"
          aria-label="Delete tracker, Strength"
          ><Trash2
        /></BarAction>
        <BarAction label="Settings"><Settings /></BarAction>
      </div>
    </ExampleGroup>
    <ExampleGroup title="At the Header’s right">
      <div class="flex flex-wrap gap-(--bar-gap)">
        <BarAction label="Ask"><MessageCircle /></BarAction>
        <BarAction label="Settings"><Settings /></BarAction>
        <BarAction label="Print…"><Printer /></BarAction>
        <BarAction label="Full screen"><Maximize /></BarAction>
      </div>
    </ExampleGroup>
  </div>
</template>
