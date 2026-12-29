<script setup lang="ts">
import { useSessionStore } from '@/stores/session'
import DemoStatus from '@/components/DemoStatus.vue'
import EmailStatus from '@/components/EmailStatus.vue'
import ImportPrompt from '@/components/ImportPrompt.vue'
import SyncStatus from '@/components/SyncStatus.vue'

const session = useSessionStore()
</script>

<!--
  The planner's messages (PlannerScreen card): the demo, sync, the email to confirm and the import,
  at the top of its first screen. That is Today while it shows (K432), and the first tracker's in
  Edit plan and in another week.
-->
<template>
  <DemoStatus />
  <SyncStatus />
  <EmailStatus />
  <ImportPrompt v-if="session.user && !session.isGuest" :key="session.user" :user="session.user" />
</template>
