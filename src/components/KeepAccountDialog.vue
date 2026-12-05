<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useSessionStore, type AuthProblem } from '@/stores/session'
import { MISMATCH, describeKeepProblem } from '@/lib/problems'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { InlineMessage } from '@/components/ui/inline-message'
import { TextField } from '@/components/ui/text-field'

const open = defineModel<boolean>('open', { default: false })

const MIN = 10
const session = useSessionStore()
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const mismatch = ref(false)
const problem = ref<AuthProblem | null>(null)

// Each opening starts afresh: nothing typed, no error left from last time. On closing, the Dialog
// returns focus to the link that opened it. If focus was lost anyway, it finds the link by its id;
// once the account is kept the link has gone with the notice, so focus goes to the page's title.
watch(open, (isOpen) => {
  if (!isOpen) {
    setTimeout(() => {
      const active = document.activeElement
      if (active && active !== document.body && active.isConnected) return
      const link = document.getElementById('demo-notice-keep')
      if (link) return link.focus({ preventScroll: true })
      const title = document.querySelector<HTMLElement>('h1')
      if (!title) return
      title.tabIndex = -1
      title.focus({ preventScroll: true })
    }, 0)
    return
  }
  email.value = ''
  password.value = ''
  confirm.value = ''
  mismatch.value = false
  problem.value = null
})

// As on Create an account: the server's refusals of the email and the password belong to those
// fields; anything else goes above the buttons.
const FIELD = { email: 'keep-email', exists: 'keep-email', password: 'keep-password' }
type FieldCode = keyof typeof FIELD
function fieldOf(p: AuthProblem | null): string | undefined {
  return p && p.code in FIELD ? FIELD[p.code as FieldCode] : undefined
}
const emailError = computed(() =>
  fieldOf(problem.value) === 'keep-email' ? describeKeepProblem(problem.value!) : undefined,
)
const passwordError = computed(() =>
  fieldOf(problem.value) === 'keep-password' ? describeKeepProblem(problem.value!) : undefined,
)
const formProblem = computed(() =>
  problem.value && !fieldOf(problem.value) ? describeKeepProblem(problem.value) : null,
)

// A field's error stays until its value changes.
watch(email, () => {
  if (emailError.value) problem.value = null
})
watch([password, confirm], () => {
  mismatch.value = false
  if (passwordError.value) problem.value = null
})

async function focus(id: string): Promise<void> {
  await nextTick()
  const input = document.getElementById(id) as HTMLInputElement | null
  input?.focus()
  input?.select()
}

async function submit(): Promise<void> {
  mismatch.value = password.value !== confirm.value
  if (mismatch.value) return focus('keep-confirm')
  if (busy.value) return
  busy.value = true
  problem.value = await session.keep(email.value.trim(), password.value)
  busy.value = false
  // Kept: the demo notice goes with the guest, and the dialog with it.
  if (!problem.value) {
    open.value = false
    return
  }
  const field = fieldOf(problem.value)
  if (field) await focus(field)
}
</script>

<!-- Keep this account (Dialog card; 3A in mockups/261205-visitor-demo): an email and a password,
     twice, as Create an account asks, over the page the visitor is on. Cancel, Escape and Close
     put focus back on the notice's link. -->
<template>
  <Dialog
    v-model:open="open"
    title="Keep this account"
    description="Add your email and a password. Your weeks stay as they are, and the account is no longer deleted."
  >
    <form id="keep-form" class="flex flex-col gap-4" @submit.prevent="submit">
      <!-- `username` rather than `email`, so password managers save the new password against it:
           the email is the name this account signs in with from now on. -->
      <TextField
        id="keep-email"
        v-model="email"
        label="Email"
        type="email"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        maxlength="254"
        required
        :error="emailError"
      />
      <TextField
        id="keep-password"
        v-model="password"
        label="Password"
        type="password"
        autocomplete="new-password"
        :minlength="MIN"
        maxlength="256"
        required
        :hint="`At least ${MIN} characters.`"
        :error="passwordError"
      />
      <TextField
        id="keep-confirm"
        v-model="confirm"
        label="Repeat password"
        type="password"
        autocomplete="new-password"
        required
        :error="mismatch ? MISMATCH : undefined"
      />
      <InlineMessage v-if="formProblem" id="keep-problem" tone="error" data-testid="keep-problem">
        {{ formProblem }}
      </InlineMessage>
    </form>
    <template #actions>
      <Button id="keep-cancel" @click="open = false">Cancel</Button>
      <Button id="keep-submit" type="submit" form="keep-form" variant="primary" :busy="busy">
        {{ busy ? 'Keeping…' : 'Keep account' }}
      </Button>
    </template>
  </Dialog>
</template>
