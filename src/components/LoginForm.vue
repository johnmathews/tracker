<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useSessionStore, type AuthProblem } from '@/stores/session'
import { describeDemoProblem, describeProblem } from '@/lib/problems'
import AuthCard from '@/components/AuthCard.vue'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import { TextField } from '@/components/ui/text-field'
import { TextLink } from '@/components/ui/text-link'

const session = useSessionStore()
const username = ref(session.user ?? '')
const password = ref('')
const busy = ref(false)
const problem = ref<AuthProblem | null>(null)
const demoBusy = ref(false)
const demoProblem = ref<AuthProblem | null>(null)

// A demo's account is gone with its session, so its line says so rather than "sign in again"
// (4A in mockups/261205-visitor-demo).
const intro = computed(() => {
  if (session.demoEnded) {
    return 'Your demo has ended, and its account was deleted. Try it again, or create an account to keep your weeks.'
  }
  return session.expired
    ? 'Your session has ended. Sign in again to keep syncing. Your changes on this device are kept.'
    : 'Sign in to see your plans and mark days on any device.'
})
// One message covers both fields: the server doesn't say which of the two was wrong.
const wrong = computed(() => problem.value?.code === 'invalid')
const describedBy = computed(() => (problem.value ? 'login-problem' : undefined))

// "Forgot your password?" only where the planner sends email; otherwise a reset is tracker-admin's.
// "Try the demo" only where it makes demo accounts (MAX_GUESTS above 0).
onMounted(() => void session.loadOptions())

/** Try the demo (1A): signed in as a new demo account, or why not in the caption's place. */
async function startDemo(): Promise<void> {
  if (demoBusy.value) return
  demoBusy.value = true
  demoProblem.value = await session.startDemo()
  demoBusy.value = false
}

async function submit(): Promise<void> {
  if (busy.value) return
  busy.value = true
  problem.value = await session.login(username.value.trim(), password.value)
  busy.value = false
  if (!problem.value) {
    password.value = ''
    return
  }
  // Back to the password, ready for another try; the error is announced by its role.
  await nextTick()
  const input = document.getElementById('login-password') as HTMLInputElement | null
  input?.focus()
  input?.select()
}
</script>

<template>
  <AuthCard title="Sign in">
    <p class="body mb-6 text-ink-secondary" data-testid="login-intro">{{ intro }}</p>
    <form class="flex flex-col gap-4" @submit.prevent="submit">
      <!-- inputmode, not type="email": an account from before invites took an email still signs
           in with its username, which the browser would refuse in an email field. -->
      <TextField
        id="login-username"
        v-model="username"
        label="Email"
        inputmode="email"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        required
        :invalid="wrong"
        :aria-describedby="describedBy"
      />
      <TextField
        id="login-password"
        v-model="password"
        label="Password"
        type="password"
        autocomplete="current-password"
        required
        :invalid="wrong"
        :aria-describedby="describedBy"
      />
      <InlineMessage v-if="problem" id="login-problem" tone="error" data-testid="login-problem">
        {{ describeProblem(problem) }}
      </InlineMessage>
      <Button type="submit" variant="primary" class="mt-2" :busy="busy">
        {{ busy ? 'Signing in…' : 'Sign in' }}
      </Button>
    </form>
    <p v-if="session.mail" class="body mt-4">
      <TextLink href="#/forgot">Forgot your password?</TextLink>
    </p>
    <!-- The visitor demo's way in (1A): an "or" rule, then a full-width secondary button outside the
         form, so Sign in stays the one primary action, and what it is in one caption line. A
         refusal takes the caption's place. -->
    <template v-if="session.demo">
      <div
        class="caption mt-6 mb-4 flex items-center gap-3 text-ink-secondary"
        data-testid="login-demo-rule"
      >
        <span aria-hidden="true" class="h-px flex-1 bg-line" />or<span
          aria-hidden="true"
          class="h-px flex-1 bg-line"
        />
      </div>
      <Button
        id="login-demo"
        class="w-full"
        :busy="demoBusy"
        :aria-describedby="demoProblem ? 'login-demo-problem' : 'login-demo-caption'"
        @click="startDemo"
      >
        {{ demoBusy ? 'Starting the demo…' : 'Try the demo' }}
      </Button>
      <InlineMessage
        v-if="demoProblem"
        id="login-demo-problem"
        tone="error"
        class="mt-2"
        data-testid="login-demo-problem"
      >
        {{ describeDemoProblem(demoProblem) }}
      </InlineMessage>
      <p v-else id="login-demo-caption" class="caption mt-2 text-ink-secondary">
        Sample weeks in an account of your own. No email needed. It’s deleted after a day.
      </p>
    </template>
    <p class="body mt-6 text-ink-secondary">
      New here? <TextLink href="#/signup">Create an account</TextLink>
    </p>
  </AuthCard>
</template>
