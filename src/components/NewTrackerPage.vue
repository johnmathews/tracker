<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useTemplateRef,
} from 'vue'
import { useTrackersStore } from '@/stores/trackers'
import { useSyncStore } from '@/stores/sync'
import { BODY, H2, ROW } from '@/lib/itemPage'
import { backToWeek, leaveForWeek } from '@/lib/routes'
import { MAX_TRACKERS, MAX_TRACKER_NAME } from '@/lib/trackers'
import { TRACKER_KINDS, TRACKER_TYPES, type TrackerTypeId } from '@/lib/trackerTypes'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TextField } from '@/components/ui/text-field'

const props = defineProps<{
  /** A style-guide example: it doesn't take focus as it arrives. */
  example?: boolean
}>()

const emit = defineEmits<{
  /** The tracker was added, with its id, just before the page goes back to the week. */
  added: [id: string]
  /** In a dialog: Cancel, or the tracker added. App closes the dialog. */
  close: []
}>()

const trackers = useTrackersStore()
const sync = useSyncStore()
const root = useTemplateRef<HTMLElement>('root')
const ids = { name: useId(), kind: useId(), list: useId(), form: useId() }

/**
 * The PageDialog New tracker is in on a laptop (K322): its title says "New tracker", and Cancel
 * and Add tracker go to its foot. Folded, New tracker is a page of its own, as before.
 */
const dialog = inject(PAGE_DIALOG, null)

/** The kinds the registry has, in its order: adding one there adds it here. */
const KIND_OPTIONS = TRACKER_KINDS.map((k) => ({ value: k, label: TRACKER_TYPES[k].label }))

const name = ref('')
const nameError = ref<string | undefined>()
const kind = ref<TrackerTypeId>('strength')
/** The chosen kind's line under the control: what you log (K128). */
const kindInfo = computed(() => TRACKER_TYPES[kind.value])

/** "1 activity", "7 activities", "no activities". */
function activities(n: number): string {
  return n === 0 ? 'no activities' : n === 1 ? '1 activity' : `${n} activities`
}

/**
 * The account's trackers, in the week's order (K322, Q3 A): each with its kind, then its size in
 * the week on show, or for a programme's, where its run is. Deleted ones are left out.
 */
const listed = computed(() =>
  trackers.ordered
    .filter((t) => t.endWeek === null)
    .map((t) => {
      const kindLabel = TRACKER_TYPES[t.kind].label
      if (!trackers.isProgramme(t.id))
        return {
          id: t.id,
          name: t.name,
          line: `${kindLabel} · ${activities(trackers.itemsOf(t.id).length)}`,
        }
      const run = sync.runs[t.id]
      const where =
        run?.week != null
          ? `, week ${run.week} of ${run.weeks}`
          : run?.status === 'ended'
            ? ', ended'
            : run?.status === 'upcoming'
              ? ', not started'
              : ''
      return { id: t.id, name: t.name, line: `${kindLabel} · a programme${where}` }
    }),
)

/** Leaves New tracker: the dialog closes, or the page goes back to the week. */
function leave(): void {
  if (dialog) emit('close')
  else leaveForWeek()
}

/** On the page, Escape goes back too (note 5), as the dialog's own does. */
function onEscape(ev: KeyboardEvent): void {
  if (ev.key !== 'Escape' || ev.defaultPrevented) return
  ev.preventDefault()
  leave()
}

// Arriving here opens at the top, where Add tracker is, with the cursor in Name.
onMounted(() => {
  if (props.example) return
  if (!dialog) {
    document.documentElement.scrollTop = 0
    document.addEventListener('keydown', onEscape)
  }
  root.value!.querySelector<HTMLInputElement>(`#${CSS.escape(ids.name)}`)!.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onEscape))

function onName(value: string | number | undefined): void {
  name.value = String(value ?? '')
  if (name.value.trim()) nameError.value = undefined
}

/** The control's options are the registry's kinds, so its value is one. */
function onKind(value: string): void {
  kind.value = value as TrackerTypeId
}

/** Set once the tracker is added: the page stays up until the week opens, and a second press of
 * Add tracker (or Enter) must not add a second tracker. */
let added = false

/**
 * Adds the tracker, empty, after every other, starting in the week on screen (K124), then goes
 * back to the week. Nothing is added while Name shows a message; focus goes to it.
 */
async function add(): Promise<void> {
  if (added) return
  const id = name.value.trim()
    ? trackers.createTracker({ name: name.value, kind: kind.value })
    : null
  if (id === null) {
    nameError.value = name.value.trim()
      ? `An account holds at most ${MAX_TRACKERS} trackers, deleted ones included.`
      : 'Enter a name.'
    await nextTick()
    root.value!.querySelector<HTMLInputElement>(`#${CSS.escape(ids.name)}`)!.focus()
    return
  }
  added = true
  emit('added', id)
  leave()
}
</script>

<!--
  New tracker (K124, K322): Edit plan's Add tracker opens it at #/new-tracker. On a laptop it is a
  PageDialog over Edit plan (Dialog card, Page; mockup 261217-modals-and-fields, Q3 A): the
  dialog's title and × head it, the account's trackers list in a column at its left, the form to
  their right, and Cancel and Add tracker sit at its foot. Folded it is a page of its own, framed
  like the new item page: Back to the week at the head's start, Cancel and Add tracker at its end,
  then "New tracker" over the Name field, and the list under the form. Escape goes back in both. A
  Kind row holds a SegmentedControl of the registry's kinds (the row's heading names it, so it has
  no label of its own), then one plain sentence for the chosen kind: what you log (K128). The list
  ends with the new tracker on `tile`, its name and kind following the form. Nothing is saved
  until Add tracker, which adds it, empty, last and in the week on screen, and goes back.
-->
<template>
  <div
    ref="root"
    class="flex flex-col"
    :class="dialog ? 'pt-[calc(var(--u)*12)]' : 'pt-[calc(var(--u)*28)] pb-[calc(var(--u)*64)]'"
    data-slot="item-page"
    data-testid="new-tracker-page"
  >
    <div
      :class="
        dialog
          ? 'grid grid-cols-[calc(var(--u)*264)_minmax(0,1fr)] items-start folded:flex folded:flex-col'
          : 'flex flex-col'
      "
    >
      <form
        :id="ids.form"
        class="min-w-0"
        :class="dialog && 'col-start-2 row-start-1 pl-[calc(var(--u)*32)] folded:pl-0'"
        novalidate
        @submit.prevent="add"
      >
        <template v-if="!dialog">
          <div
            class="flex flex-wrap items-center justify-between gap-x-[calc(var(--u)*16)] gap-y-2"
          >
            <Tooltip text="Back to the week">
              <IconButton
                label="Back to the week"
                href="#/"
                size="week"
                class="-ml-3 self-center text-ink-secondary hover:text-ink"
                data-testid="back-to-week"
                @click="backToWeek"
              >
                <ArrowLeft />
              </IconButton>
            </Tooltip>
            <div class="flex items-center gap-[calc(var(--u)*12)]">
              <Button variant="quiet" data-testid="new-tracker-cancel" @click="leave"
                >Cancel</Button
              >
              <Button type="submit" variant="primary" data-testid="new-tracker-add"
                >Add tracker</Button
              >
            </div>
          </div>
          <h1
            class="label mt-[calc(var(--u)*16)] text-(length:--set-label) leading-snug text-ink-secondary"
          >
            New tracker
          </h1>
        </template>
        <!-- In the dialog: Cancel and Add tracker at its foot, Add tracker submitting this form. -->
        <Teleport v-else-if="dialog.foot" defer :to="dialog.foot">
          <Button variant="quiet" data-testid="new-tracker-cancel" @click="leave">Cancel</Button>
          <Button type="submit" :form="ids.form" variant="primary" data-testid="new-tracker-add"
            >Add tracker</Button
          >
        </Teleport>
        <TextField
          :id="ids.name"
          :model-value="name"
          label="Name"
          :error="nameError"
          :maxlength="MAX_TRACKER_NAME"
          autocomplete="off"
          class="mb-[calc(var(--u)*28)] w-full max-w-[max(20rem,calc(var(--u)*560))]"
          :class="dialog ? 'mt-0' : 'mt-[calc(var(--u)*12)]'"
          data-testid="new-tracker-name"
          @update:model-value="onName"
        />

        <!-- Kind: a row of the page, or in the dialog its label over the control (Q3 A). -->
        <section
          :aria-labelledby="ids.kind"
          :class="dialog ? 'flex flex-col gap-[calc(var(--u)*10)]' : ROW"
          data-testid="new-tracker-kind"
        >
          <h2
            :id="ids.kind"
            :class="dialog ? 'label text-(length:--set-label) leading-snug text-ink' : H2"
          >
            Kind
          </h2>
          <div :class="BODY">
            <div class="flex flex-col items-start gap-[calc(var(--u)*16)]">
              <SegmentedControl
                :model-value="kind"
                ariaLabel="Kind"
                :options="KIND_OPTIONS"
                @update:model-value="onKind"
              />
              <div
                class="body flex max-w-[60ch] flex-col gap-1 text-(length:--set-text) leading-normal text-ink"
                aria-live="polite"
                data-testid="new-tracker-kind-line"
              >
                <p>{{ kindInfo.settings }}</p>
              </div>
            </div>
          </div>
        </section>
      </form>

      <!-- The account's trackers, then the new one, filling in as it is named (Q3 A). -->
      <section
        :aria-labelledby="ids.list"
        class="flex min-w-0 flex-col gap-[calc(var(--u)*10)]"
        :class="
          dialog
            ? 'col-start-1 row-start-1 self-stretch border-r border-line pr-[calc(var(--u)*24)] folded:mt-6 folded:border-t folded:border-r-0 folded:pt-6 folded:pr-0'
            : 'mt-[calc(var(--u)*28)] border-t border-line pt-[calc(var(--u)*28)]'
        "
        data-testid="new-tracker-list"
      >
        <h2 :id="ids.list" class="label text-(length:--set-label) leading-snug text-ink-secondary">
          Your trackers
        </h2>
        <ul class="flex flex-col">
          <li
            v-for="t in listed"
            :key="t.id"
            class="flex min-w-0 flex-col gap-0.5 rounded-md py-2"
            :class="dialog ? 'px-3' : '-mx-3 px-3'"
          >
            <span
              class="text-(length:--set-text) leading-snug font-semibold break-words text-ink"
              >{{ t.name }}</span
            >
            <span class="text-(length:--set-caption) leading-snug text-ink-secondary">{{
              t.line
            }}</span>
          </li>
          <!-- A preview of what Add tracker makes: the form says it to a screen reader. -->
          <li
            class="flex min-w-0 flex-col gap-0.5 rounded-md bg-tile py-2"
            :class="dialog ? 'px-3' : '-mx-3 px-3'"
            aria-hidden="true"
            data-testid="new-tracker-fresh"
          >
            <span
              class="text-(length:--set-text) leading-snug break-words"
              :class="name.trim() ? 'font-semibold text-ink' : 'text-ink-secondary'"
              >{{ name.trim() || 'New tracker' }}</span
            >
            <span class="text-(length:--set-caption) leading-snug text-ink-secondary"
              >{{ kindInfo.label }} · new</span
            >
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
