<script setup lang="ts">
import { computed } from 'vue'
import { Mail } from '@lucide/vue'
import { useSessionStore } from '@/stores/session'
import { describeProblem } from '@/lib/problems'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'

const session = useSessionStore()

const text = computed(() => {
  const { problem, sent } = session.resend
  if (problem) return describeProblem(problem)
  if (sent) return `A new link is on its way to ${session.user}.`
  return `The link is in the email sent to ${session.user}.`
})
</script>

<!-- Until the account's email is confirmed (Banner card, "Confirm your email"): neutral, since
     nothing is wrong, with the one action that helps. Once a new link is sent, the action goes. -->
<template>
  <div data-noprint aria-live="polite">
    <Banner
      v-if="session.confirmed === false"
      class="mt-4"
      :icon="Mail"
      lead="Confirm your email."
      data-testid="email-status"
    >
      {{ text }}
      <template v-if="!session.resend.sent" #action>
        <Button size="sm" :busy="session.resend.busy" @click="session.resendConfirmation">
          {{ session.resend.busy ? 'Sending…' : 'Send it again' }}
        </Button>
      </template>
    </Banner>
  </div>
</template>
