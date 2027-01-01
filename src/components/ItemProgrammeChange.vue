<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { ChevronLeft } from '@lucide/vue'
import { itemHref } from '@/lib/routes'
import {
  activityOptions,
  firstChangeDay,
  type ChangeKind,
  type ChangePreview,
  type Run,
  type SheetStart,
} from '@/lib/programmes'
import { useProgrammesStore } from '@/stores/programmes'
import { Button } from '@/components/ui/button'
import { ChangeSheet } from '@/components/ui/change-sheet'
import { ProgrammeGrid } from '@/components/ui/programme-grid'

const props = defineProps<{
  /** The programme tracker's id. */
  tracker: string
  /** The activity's key, which is its item's id (§8.6). */
  activity: string
  run: Run
}>()
const emit = defineEmits<{
  /** A change was confirmed. */
  done: []
}>()

/** The plan with the change is on show (K148), in place of the page's sections and foot. */
const previewing = defineModel<boolean>('previewing', { required: true })

const store = useProgrammesStore()
const barId = useId()
const sheet = ref<SheetStart | null>(null)
const sheetKey = ref(0)
const sheetOpen = ref(false)
const sheetRef = useTemplateRef<InstanceType<typeof ChangeSheet>>('sheetRef')
const shownChange = ref<{ preview: ChangePreview; sentence: string } | null>(null)
const showing = computed(() => shownChange.value !== null && !sheetOpen.value)
watch(showing, (on) => (previewing.value = on), { flush: 'sync' })
const confirming = ref(false)

/** Opens the ChangeSheet with its change chosen, from today (ChangeSheet card). */
function open(kind: ChangeKind): void {
  shownChange.value = null
  const name = props.run.grid.activities.find((a) => a.key === props.activity)!.name
  sheet.value = {
    title: `Change ${name}`,
    options: activityOptions(props.run, props.activity),
    kind,
    field: null,
    activity: props.activity,
    from: firstChangeDay(props.run),
    scope: 'on',
    undo: null,
  }
  sheetKey.value++
  sheetOpen.value = true
}
defineExpose({ open })

function onSheetOpen(next: boolean): void {
  sheetOpen.value = next
  if (next) shownChange.value = null
  else if (!shownChange.value) sheet.value = null
}

/**
 * Resolves once the closing sheet has left the page, after its closing animation, and a task
 * later: its focus scope hands focus back then, and the bar must take it after that.
 */
function sheetGone(): Promise<void> {
  return new Promise((resolve) => {
    const check = () =>
      document.querySelector('[data-testid="change-sheet"]')
        ? requestAnimationFrame(check)
        : setTimeout(resolve)
    check()
  })
}

async function onShowInPlan(preview: ChangePreview, sentence: string): Promise<void> {
  shownChange.value = { preview, sentence }
  await nextTick()
  await sheetGone()
  document.getElementById(barId)?.focus()
}

function onDone(): void {
  shownChange.value = null
  sheet.value = null
  emit('done')
}

async function confirmFromBar(): Promise<void> {
  confirming.value = true
  await sheetRef.value!.confirmChange()
  confirming.value = false
}

const CONTROL =
  'folded:h-auto folded:min-h-12 folded:gap-2 folded:px-2 folded:py-1 folded:leading-5 folded:whitespace-normal'
</script>

<!--
  A programme activity's Pause, Resume and End (ItemPage card, K505), each previewed in the
  ChangeSheet before anything changes. Show it in the programme (K148) puts the sheet away and shows the
  run's plan with the change in its cells, with the overview's bar at the foot.
-->
<template>
  <!-- The page's foot keeps clear of the bar, as the overview's does. -->
  <ProgrammeGrid
    v-if="showing"
    class="mb-56"
    :grid="shownChange!.preview.grid"
    :kind="run.kind"
    mode="preview"
    :changes="shownChange!.preview.cells"
    label="The plan with the change, week by week"
    :item-href="(key) => itemHref(tracker, key)"
  />
  <div
    v-if="showing"
    :id="barId"
    role="region"
    :aria-labelledby="`${barId}-words`"
    tabindex="-1"
    class="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line bg-panel px-(--screen-pad-x) py-3.5 shadow-overlay focus:outline-none print:hidden"
    data-testid="change-preview-bar"
  >
    <p
      :id="`${barId}-words`"
      class="min-w-0 flex-[1_1_320px] text-(length:--set-text) leading-[1.45] text-ink"
    >
      <b class="font-semibold">Previewing a change.</b> {{ shownChange!.sentence }} Not saved yet.
    </p>
    <div class="flex flex-wrap gap-3 folded:grid folded:basis-full folded:grid-cols-2 folded:gap-2">
      <Button :class="CONTROL" data-testid="change-preview-back" @click="onSheetOpen(true)"
        ><ChevronLeft :stroke-width="1.5" />Back to the change</Button
      >
      <Button
        variant="primary"
        :class="CONTROL"
        :busy="confirming"
        data-testid="change-preview-confirm"
        @click="confirmFromBar"
        >Confirm change</Button
      >
    </div>
  </div>

  <ChangeSheet
    v-if="sheet"
    ref="sheetRef"
    :key="sheetKey"
    :open="sheetOpen"
    :run="run"
    :start="sheet"
    :preview="(request) => store.previewChange(tracker, request)"
    :confirm="(request, rev) => store.confirmChange(tracker, request, rev)"
    @update:open="onSheetOpen"
    @show-in-plan="onShowInPlan"
    @done="onDone"
  />
</template>
