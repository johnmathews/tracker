<script setup lang="ts">
import { computed, watch } from 'vue'
import type { ExportData } from '@/lib/transfer'
import { usePlannerStore } from '@/stores/planner'
import { useSyncStore } from '@/stores/sync'
import { useImportAnswer } from '@/composables/importAnswer'
import { useImportSummary } from '@/composables/importSummary'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import { readLegacyData, writeImportMarker, type ImportMarker } from '@/lib/legacy'

/**
 * The first-login prompt: this browser holds a log from before accounts, and this user has not
 * answered for it yet. "Add to my account" merges it on the server (never deleting), "Not mine"
 * remembers the answer, and "Later" asks again on the next load.
 */
const props = defineProps<{ user: string }>()
const ADD_FAILED: Record<'offline' | 'server' | 'auth' | 'quota' | 'too-large' | 'error', string> =
  {
    offline: 'Can’t reach the server, so nothing was added. Try again when you’re online.',
    server: 'The server had a problem, so nothing was added. Try again in a while.',
    auth: 'Your session has ended. Sign in again to add it.',
    quota: 'Your account is full, so nothing was added.',
    'too-large': 'There is too much here to add at once, so nothing was added.',
    error: 'Something went wrong, so nothing was added. Try again later.',
  }
const planner = usePlannerStore()
const sync = useSyncStore()
const summary = useImportSummary()

// One instance per user (App keys it on the user), whose answer outlives it: the messages change
// screens (K432).
const state = useImportAnswer(props.user)

const data = computed(() =>
  // Only against the account as the server holds it: a cached copy could be stale.
  sync.fresh && !state.marker ? readLegacyData(planner.currentWeekKey) : null,
)

// Data already in the account (imported on another device, say) needs no question.
watch(
  () => (data.value ? summary.addsAnything(data.value) : true),
  (addsSomething) => {
    if (!addsSomething && !state.marker) answer('imported')
  },
  { immediate: true },
)

const show = computed(() => state.added || (!state.later && data.value !== null))

function answer(value: ImportMarker): void {
  writeImportMarker(props.user, value)
  state.marker = value
}

async function addToAccount(log: ExportData): Promise<void> {
  if (state.busy) return
  state.busy = true
  state.problem = null
  const outcome = await sync.importFile(log)
  state.busy = false
  if (outcome.ok) {
    answer('imported')
    state.added = true
  } else {
    state.problem = ADD_FAILED[outcome.code]
  }
}
</script>

<!-- A Panel (brand/design-system/project/components/Panel): it sits apart from the week, so it
     is raised; the actions follow Button order, the least first and the primary last, at the right. -->
<template>
  <section
    v-if="show"
    class="mt-4 rounded-lg border border-line bg-panel p-6 shadow-overlay"
    aria-labelledby="import-prompt-title"
    data-testid="import-prompt"
    data-noprint
  >
    <h2 id="import-prompt-title" class="title-2 text-ink">
      {{ state.added ? 'Added to your account' : 'Older log found' }}
    </h2>
    <template v-if="state.added">
      <InlineMessage tone="success" class="mt-2">
        The log from this browser is now in your account.
      </InlineMessage>
      <div class="mt-4 flex justify-end">
        <Button @click="state.added = false">Close</Button>
      </div>
    </template>
    <template v-else-if="data">
      <p class="body mt-2 text-ink-secondary">
        This browser has a log that isn’t in any account. If it’s yours, add it to your account.
        {{ summary.describe(data) }}
      </p>
      <InlineMessage v-if="state.problem" tone="error" class="mt-4">{{
        state.problem
      }}</InlineMessage>
      <div class="mt-4 flex flex-wrap justify-end gap-3">
        <Button variant="quiet" @click="state.later = true">Later</Button>
        <Button @click="answer('dismissed')">Not mine</Button>
        <Button variant="primary" :busy="state.busy" @click="addToAccount(data)">
          {{ state.busy ? 'Adding…' : 'Add to my account' }}
        </Button>
      </div>
    </template>
  </section>
</template>
