<script setup lang="ts">
import { ref } from 'vue'
import { NotesEditor } from '@/components/ui/notes-editor'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

const HINT = 'Select words to format them. “- ” starts a list, and **bold** works as you type.'
const notes = ref(
  '**Hinge, don’t squat.** Let the bell float to chest height.\n\n- Brace before each rep\n- Breathe out at the top\n\nThe [RKC video](https://www.youtube.com/watch?v=YSxHifyI6s8) shows the *hip snap* well.',
)
const empty = ref('')
const long = ref('Tempo 3-1-1. '.repeat(1510))
const tooLong = ref('Tempo 3-1-1. '.repeat(1550))
</script>

<!-- The card's states (components/NotesEditor/preview.html), in its copy. Click the notes to edit
     them where they stand; select words for the FormatBar. -->
<template>
  <ExampleGroup>
    <StateExample state="Notes: click to edit, select words to format" class="w-full">
      <p id="sg-notes-editor-label" class="sr-only">Notes</p>
      <NotesEditor
        id="sg-notes-editor-notes"
        v-model="notes"
        labelledby="sg-notes-editor-label"
        :hint="HINT"
        class="w-full"
      />
    </StateExample>
    <StateExample state="No notes: the open box (K237)" class="w-full">
      <NotesEditor
        id="sg-notes-editor-empty"
        v-model="empty"
        labelledby="sg-notes-editor-label"
        :hint="HINT"
        class="w-full"
      />
    </StateExample>
    <StateExample state="Count, from 19,000 characters" class="w-full">
      <NotesEditor
        id="sg-notes-editor-count"
        v-model="long"
        labelledby="sg-notes-editor-label"
        :hint="HINT"
        :max-length="20000"
        class="max-h-48 w-full overflow-hidden"
      />
    </StateExample>
    <StateExample state="Error" class="w-full">
      <NotesEditor
        id="sg-notes-editor-error"
        v-model="tooLong"
        labelledby="sg-notes-editor-label"
        error="These notes are 20,150 characters. Shorten them to 20,000 or fewer to save them."
        :max-length="20000"
        class="max-h-48 w-full overflow-hidden"
      />
    </StateExample>
  </ExampleGroup>
</template>
