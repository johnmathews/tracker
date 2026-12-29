<script setup lang="ts">
import { FormatBar } from '@/components/ui/format-bar'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'
</script>

<!-- The card's states (components/FormatBar/preview.html). The bar only draws and reports; the
     NotesEditor places it and applies the format. Press Link for its field, and Add with nothing in it for its message (K480). -->
<template>
  <ExampleGroup>
    <StateExample state="Over a selection (laptop)">
      <FormatBar />
    </StateExample>
    <StateExample state="The selection is bold and a link: their buttons pressed">
      <FormatBar :active="{ bold: true, link: true }" />
    </StateExample>
    <StateExample state="Above the keyboard (phone, K256)" class="w-full max-w-sm">
      <FormatBar docked />
    </StateExample>
  </ExampleGroup>
</template>
