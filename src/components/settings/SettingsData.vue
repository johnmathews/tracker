<script setup lang="ts">
import { ref } from 'vue'
import { Download, Upload } from '@lucide/vue'
import { useSessionStore } from '@/stores/session'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import type { useDataFile } from '@/composables/dataFile'

const props = defineProps<{
  file: ReturnType<typeof useDataFile>
  /** The section's heading, which names the buttons. */
  labelledby: string
}>()
const session = useSessionStore()
const { pending, notice, importing } = props.file
const fileInput = ref<HTMLInputElement | null>(null)
</script>

<!--
  Settings › Your data (SettingsPage card): Export and Import, the text then its buttons beside it
  (K53), and the question an import asks first.
-->
<template>
  <div class="flex min-w-0 flex-col gap-(--set-gap)">
    <!-- The text, then its buttons beside it (K53). -->
    <div class="flex flex-wrap items-center gap-x-(--set-gap) gap-y-3">
      <p class="body max-w-[34ch] text-(length:--set-text) leading-normal text-ink-secondary">
        Export saves everything to a file.<template v-if="!session.isGuest">
          Import adds a file’s plans and marks to yours.</template
        >
      </p>
      <div role="group" :aria-labelledby="labelledby" class="flex flex-wrap gap-3">
        <Button @click="file.exportData"><Download :stroke-width="1.5" />Export</Button>
        <!-- A guest can't import (the visitor demo): the API refuses it. -->
        <Button v-if="!session.isGuest" @click="fileInput?.click()"
          ><Upload :stroke-width="1.5" />Import…</Button
        >
        <input
          v-if="!session.isGuest"
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          aria-label="Export file to import"
          data-testid="import-file"
          @change="file.onFile"
        />
      </div>
    </div>
    <div v-if="pending" class="flex flex-col gap-2" role="group" aria-label="Confirm import">
      <p class="body text-(length:--set-text) leading-normal text-ink" data-testid="import-summary">
        {{ file.describe(pending) }}
      </p>
      <div class="flex gap-3">
        <Button @click="file.cancelImport">Cancel</Button>
        <Button variant="primary" :busy="importing" @click="file.confirmImport(pending)">
          Import
        </Button>
      </div>
    </div>
    <InlineMessage v-if="notice" :tone="notice.tone" data-testid="import-notice">
      {{ notice.text }}
    </InlineMessage>
  </div>
</template>
