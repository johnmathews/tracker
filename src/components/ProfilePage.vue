<script setup lang="ts">
import { computed, inject, onMounted, ref, useId, useTemplateRef } from 'vue'
import { ArrowLeft, LogOut } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { MAX_GOALS, MAX_LIMITS, normaliseGoals, normaliseLimits } from '@/lib/storage'
import { useNoteDraft } from '@/composables/noteDraft'
import { useSignOut } from '@/composables/signOut'
import { cn } from '@/lib/utils'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { InlineMessage } from '@/components/ui/inline-message'
import { TextArea } from '@/components/ui/text-area'

const store = usePlannerStore()
const session = useSessionStore()
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const signOutButton = useTemplateRef<InstanceType<typeof Button>>('signOutButton')
const ids = { account: useId(), goals: useId(), limits: useId() }

/**
 * In the narrow PageDialog on a laptop (K339): the dialog's head holds the title and ×, so there is
 * no arrow back and no `<h1>`; each section's heading sits in a 160u column, the sections
 * 24u apart. Folded, it is a page.
 */
const inDialog = inject(PAGE_DIALOG, null) !== null
const root = useTemplateRef<HTMLElement>('root')
/** A section's row; in the dialog the first has no line over it (mockup 261218-settings-profile-modals). */
function sectionClass(first: boolean): string {
  return inDialog
    ? cn(
        'grid grid-cols-[calc(var(--u)*160)_minmax(0,1fr)] items-start py-[calc(var(--u)*24)] folded:flex folded:flex-col folded:items-stretch folded:gap-4',
        first ? 'pt-[calc(var(--u)*12)]' : 'border-t border-line',
      )
    : 'grid grid-cols-[var(--grid-name-w)_minmax(0,1fr)] items-start border-t border-line py-(--set-sec-y) folded:flex folded:flex-col folded:items-stretch folded:gap-4'
}

/** My goals and Your limits (K107): each box saves when typing pauses (F18). */
const goals = useNoteDraft({
  saved: () => store.goals,
  known: () => store.goalsKnown,
  set: (text) => store.setGoals(text),
  normalise: normaliseGoals,
})
const limits = useNoteDraft({
  saved: () => store.limits,
  known: () => store.limitsKnown,
  set: (text) => store.setLimits(text),
  normalise: normaliseLimits,
})

// Arriving on the page moves focus to its heading, so a screen reader starts at the top. In the
// dialog it goes to Your goals' box, the first field (Dialog card), or, while that note isn't known,
// to the dialog itself: never to Sign out.
const goalsEditable = computed(() => goals.editable.value)
onMounted(() => {
  if (heading.value) return heading.value.focus()
  const box = goalsEditable.value
    ? root.value?.querySelector<HTMLElement>('[data-testid="goals"]')
    : root.value?.closest<HTMLElement>('[data-slot="page-dialog"]')
  box?.focus()
})

const signOut = useSignOut()
const signOutProblem = ref<string | null>(null)
async function startSignOut(): Promise<void> {
  signOutProblem.value = await signOut.start()
}
/** The Sign out button, where focus returns once the sign-out question closes. */
function signOutTarget(): HTMLElement | null {
  return (signOutButton.value?.$el as HTMLElement | undefined) ?? null
}
</script>

<!--
  Profile (brand/design-system/project/components/ProfilePage, K106), at #/profile: on a laptop in
  the narrow PageDialog (K339), folded a page on the SettingsPage's frame with no Header: a link
  back to the week, the heading, then Account (who is signed in, Sign out), Your goals and Your
  limits (K107). Each note saves when typing pauses; there is no Save. Sign out's question opens
  over the dialog, and Esc closes the question first.
-->
<template>
  <div
    ref="root"
    class="flex flex-col"
    :class="!inDialog && 'pt-[calc(var(--u)*28)] pb-[calc(var(--u)*64)]'"
    data-slot="profile-page"
    data-testid="profile-page"
    data-noprint
  >
    <Tooltip v-if="!inDialog" text="Back to the week">
      <IconButton
        label="Back to the week"
        href="#/"
        size="week"
        class="-ml-3 self-start text-ink-secondary hover:text-ink"
        data-testid="back-to-week"
        data-page-back
      >
        <ArrowLeft />
      </IconButton>
    </Tooltip>
    <h1
      v-if="!inDialog"
      ref="heading"
      tabindex="-1"
      class="title-1 mt-[calc(var(--u)*12)] mb-[calc(var(--u)*28)] text-(length:--fs-title) leading-tight text-ink focus:outline-none"
    >
      Profile
    </h1>

    <section :aria-labelledby="ids.account" :class="sectionClass(true)">
      <h2 :id="ids.account" class="title-2 text-(length:--set-h2) leading-tight text-ink">
        Account
      </h2>
      <div class="flex min-w-0 flex-col gap-(--set-gap)">
        <div class="flex flex-wrap items-center gap-x-(--set-gap) gap-y-3">
          <p
            class="body min-w-0 text-(length:--set-text) leading-normal break-words text-ink-secondary"
            data-testid="signed-in-as"
          >
            <!-- A demo's name is made up and means nothing to the visitor (visitor demo spec). -->
            <template v-if="session.isGuest"
              >Signed in to a <span class="font-semibold text-ink">demo account</span></template
            >
            <template v-else
              >Signed in as <span class="font-semibold text-ink">{{ session.user }}</span></template
            >
          </p>
          <Button ref="signOutButton" @click="startSignOut"
            ><LogOut :stroke-width="1.5" />Sign out</Button
          >
        </div>
        <InlineMessage v-if="signOutProblem" tone="error" data-testid="sign-out-problem">
          {{ signOutProblem }}
        </InlineMessage>
      </div>
    </section>

    <section :aria-labelledby="ids.goals" :class="sectionClass(false)">
      <h2 :id="ids.goals" class="title-2 text-(length:--set-h2) leading-tight text-ink">
        Your goals
      </h2>
      <TextArea
        v-model="goals.draft.value"
        label="What you’re working towards"
        hint="Ask and your connected apps read this. Nothing else does."
        rows="4"
        :maxlength="MAX_GOALS"
        :disabled="!goals.editable.value"
        class="max-w-[calc(var(--u)*900)] min-w-0"
        data-testid="goals"
        @input="goals.onInput"
        @blur="goals.commit"
      />
    </section>

    <section :aria-labelledby="ids.limits" :class="sectionClass(false)">
      <h2 :id="ids.limits" class="title-2 text-(length:--set-h2) leading-tight text-ink">
        Your limits
      </h2>
      <TextArea
        v-model="limits.draft.value"
        label="What you have to work around"
        hint="Injuries, equipment, time and food. Ask and your connected apps read this too."
        rows="4"
        :maxlength="MAX_LIMITS"
        :disabled="!limits.editable.value"
        class="max-w-[calc(var(--u)*900)] min-w-0"
        data-testid="limits"
        @input="limits.onInput"
        @blur="limits.commit"
      />
    </section>

    <ConfirmDialog
      v-model:open="signOut.asking.value"
      :title="signOut.title.value"
      :message="signOut.message.value"
      :confirm-label="signOut.confirmLabel.value"
      :busy="signOut.busy.value"
      :error="signOut.error.value"
      :return-focus="signOutTarget"
      @confirm="signOut.confirm"
    />
  </div>
</template>
