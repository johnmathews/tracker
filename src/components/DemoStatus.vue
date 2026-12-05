<script setup lang="ts">
import { computed, inject } from 'vue'
import { useSessionStore } from '@/stores/session'
import { usePlannerStore } from '@/stores/planner'
import { untilText } from '@/lib/dates'
import { OPEN_KEEP_ACCOUNT } from '@/composables/keepAccount'
import { DemoNotice } from '@/components/ui/demo-notice'

const session = useSessionStore()
const planner = usePlannerStore()
// Provided by App, which mounts the keep dialog once.
const openKeep = inject(OPEN_KEEP_ACCOUNT)

// The planner's clock, which the app moves on every minute, so "tomorrow" becomes "today" at
// midnight in a tab left open.
const when = computed(() =>
  session.guestUntil === null ? '' : untilText(session.guestUntil, planner.now),
)
</script>

<!-- While a visitor demo is signed in (DemoNotice card, 2B in mockups/261205-visitor-demo): one line
     under the header on every page that shows the sync status, above it, that can't be dismissed.
     Keep this account opens the keep dialog App mounts once. -->
<template>
  <DemoNotice
    v-if="session.isGuest"
    id="demo-notice"
    class="mb-3"
    :when="when"
    keep-id="demo-notice-keep"
    data-testid="demo-notice"
    @keep="openKeep?.()"
  />
</template>
