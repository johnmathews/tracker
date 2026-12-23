<script setup lang="ts">
import { ref } from 'vue'
import { Button } from '@/components/ui/button'
import { ShortcutsDialog } from '@/components/ui/shortcuts-dialog'
import { shortcutList } from '@/lib/shortcutList'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

const open = ref(false)
const groups = shortcutList({ ask: true, fullscreen: true, week: true })
</script>

<!-- The card's list (components/ShortcutsDialog/preview.html), opened by a button here and by ? in
     the app. -->
<template>
  <ExampleGroup title="The app’s shortcuts">
    <StateExample state="Press, then Escape, × or ? to close">
      <Button id="sg-shortcuts-dialog-open" @click="open = true">Keyboard shortcuts</Button>
    </StateExample>
    <ShortcutsDialog v-model:open="open" :groups="groups" />
  </ExampleGroup>
</template>
