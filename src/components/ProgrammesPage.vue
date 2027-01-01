<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef } from 'vue'
import {
  Check,
  ChevronRight,
  Copy,
  CopyPlus,
  Ellipsis,
  Eye,
  EyeOff,
  Pencil,
  Play,
  RefreshCw,
  Share,
  Trash2,
} from '@lucide/vue'
import { useConfirm } from '@/composables/useConfirm'
import { editProgrammeHref, programmeHref } from '@/lib/routes'
import { runLine, type ProgrammeSummary, type PublishPreview } from '@/lib/programmes'
import { COPIED_LABEL, SHARED_LEAD, factsLine } from '@/lib/sharedLibrary'
import { useProgrammesStore } from '@/stores/programmes'
import { useSessionStore } from '@/stores/session'
import PublishDialog from '@/components/PublishDialog.vue'
import SharedPreviewDialog from '@/components/SharedPreviewDialog.vue'
import AppPageHead from '@/components/AppPageHead.vue'
import { Button, buttonVariants } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AddProgramme from '@/components/programmes/AddProgramme.vue'
import OrderTab from '@/components/programmes/OrderTab.vue'
import StartProgramme from '@/components/programmes/StartProgramme.vue'
import { META, NAME } from '@/components/programmes/styles'
import { useProgrammeAdd } from '@/composables/programmeAdd'
import { useProgrammeLanding } from '@/composables/programmeLanding'
import { useProgrammeStart } from '@/composables/programmeStart'
import { useReferenceLibrary } from '@/composables/referenceLibrary'

const TABS = [
  ['running', 'Started'],
  ['order', 'Order'],
  ['library', 'Library'],
  ['reference', 'Reference'],
  ['add', 'Add'],
] as const
type Tab = (typeof TABS)[number][0]

const OFFLINE =
  'Can’t reach the server, so programmes can’t be added or started now. Try again when you’re online.'
const ORDER_OFFLINE =
  'Can’t reach the server, so the order can’t be changed now. Try again when you’re online.'

const store = useProgrammesStore()
const session = useSessionStore()
const { confirm } = useConfirm()
const root = useTemplateRef<HTMLElement>('root')
const heading = useTemplateRef<InstanceType<typeof AppPageHead>>('heading')
const headingId = useId()

const tab = ref<Tab>('running')
const openTab = computed({
  get: () => tab.value,
  set: (value: string) => (tab.value = value as Tab),
})

// Arriving here moves focus to the page's heading, so a screen reader starts at the top.
onMounted(() => {
  heading.value!.focus()
  void store.loadPage()
  void store.loadShared()
})

/** The runs still going: running, paused or yet to start. */
const live = computed(() =>
  Object.entries(store.runs)
    .filter(([, run]) => run.status !== 'ended')
    .map(([tracker, run]) => ({ tracker, run, line: runLine(run) })),
)

/** A line over the library: an action that failed, or a programme just added. */
const libraryNote = ref<{ tone: 'error' | 'success'; text: string } | null>(null)

const programmeStart = useProgrammeStart({
  root,
  failed: (message) =>
    (libraryNote.value = message === null ? null : { tone: 'error', text: message }),
})
const { opened, open: openStart } = programmeStart

const add = useProgrammeAdd({
  added: (name) => {
    tab.value = 'library'
    libraryNote.value = { tone: 'success', text: `${name} is in the library.` }
  },
})

const { landing, landOn } = useProgrammeLanding({
  root,
  // The copy lands in Library, so that tab opens (K177).
  openLibrary: () => (tab.value = 'library'),
})
const {
  referenceNote,
  copied,
  copyShared,
  previewing,
  previewOpen,
  previewError,
  previewBusy,
  previewWarning,
  openPreview,
  copyFromPreview,
} = useReferenceLibrary({ landOn })

async function duplicate(p: ProgrammeSummary): Promise<void> {
  libraryNote.value = null
  const res = await store.duplicate(p.id)
  if (!res.ok) libraryNote.value = { tone: 'error', text: res.message! }
}

async function remove(p: ProgrammeSummary): Promise<void> {
  libraryNote.value = null
  const yes = await confirm({
    title: `Remove ${p.name}?`,
    message: 'This removes it from your library. Trackers started from it stay.',
    confirmLabel: 'Remove',
    removes: true,
  })
  if (!yes) return
  const at = (store.library ?? []).findIndex((q) => q.id === p.id)
  const res = await store.remove(p.id)
  if (!res.ok) {
    libraryNote.value = { tone: 'error', text: res.message! }
    return
  }
  // The row went with the focus on it: the one in its place takes it, or the one before, or the tab.
  // After the dialog's own focus return, which waits a task.
  await new Promise((resolve) => setTimeout(resolve, 0))
  const next = store.library?.[at] ?? store.library?.[at - 1]
  root.value
    ?.querySelector<HTMLElement>(
      next
        ? `[data-programme="${CSS.escape(next.id)}"] h2`
        : '[data-testid="programmes-tab-library"]',
    )
    ?.focus()
}

/** The programme Publish opened, with the server's preview; the dialog shows while `publishOpen`. */
const publishing = ref<{ id: string; preview: PublishPreview } | null>(null)
const publishOpen = ref(false)

/** Publish or Publish again, from the More menu: the dialog opens on the server's preview (S5). */
async function openPublish(p: ProgrammeSummary): Promise<void> {
  libraryNote.value = null
  const res = await store.previewPublish(p.id)
  if (!res.ok) {
    libraryNote.value = { tone: 'error', text: res.message! }
    return
  }
  publishing.value = { id: p.id, preview: res.data }
  publishOpen.value = true
}

function onPublished(name: string): void {
  libraryNote.value = { tone: 'success', text: `${name} is in Reference.` }
}

/** The row's More button, where focus goes back after the Unpublish question. */
function moreButton(id: string): HTMLElement | null {
  return root.value!.querySelector<HTMLElement>(
    `[data-programme="${CSS.escape(id)}"] [data-testid="library-more"]`,
  )
}

/** Unpublish asks first; copies people made stay theirs. */
async function unpublish(p: ProgrammeSummary): Promise<void> {
  libraryNote.value = null
  const yes = await confirm({
    title: `Unpublish ${p.name}?`,
    message: 'This removes it from Reference. Copies people have made stay.',
    confirmLabel: 'Unpublish',
    returnFocus: () => moreButton(p.id),
  })
  if (!yes) return
  const res = await store.unpublish(p.shared!.id)
  if (!res.ok) libraryNote.value = { tone: 'error', text: res.message! }
}
</script>

<!--
  The Programmes page (brand/design-system/project/components/ProgrammesPage, K147, spec §9.1), at
  #/programmes, in the page's centred column (K176) under the tracker's own top line (AppPageHead,
  K397), at the tracker's sizes (`data-page-sizes`, K402): five tabs. Started (K161: "Running" is also an activity's name) lists each live run as a
  link to its overview. Order (OrderTab, the OrderList card) is the order the programmes and rest days
  take turns in. Library lists the account's programmes; Preview and start opens one in
  place, framed in ink, with its name, start day and parameters and the server's plan as a live
  preview. Reference (K177) lists the shared library: each shared programme with Preview (K173) and
  Copy to library (asked first, K172), after which the copy lands first in Library (K174). An
  admin's rows add a More menu (Publish, or Publish again and Unpublish) and a Published chip;
  Publish opens PublishDialog on the server's preview. Add takes pasted JSON (or a file) to the validator, listing every problem with
  its path. Offline, what needs the server is disabled, with one line saying why; the lists still
  show what was last loaded.
-->
<template>
  <div
    ref="root"
    class="flex flex-col pb-[calc(var(--u)*64)]"
    data-page-column
    data-page-sizes="tracker"
    data-slot="settings-page"
    data-testid="programmes-page"
    data-noprint
  >
    <AppPageHead ref="heading" title="Programmes" :heading-id="headingId" />

    <InlineMessage v-if="store.loadFailure" tone="error" class="mt-4">{{
      store.loadFailure
    }}</InlineMessage>

    <Tabs v-model="openTab">
      <TabsList :aria-labelledby="headingId" class="gap-x-[calc(var(--u)*32)] folded:gap-x-4">
        <TabsTrigger
          v-for="[key, label] in TABS"
          :key="key"
          :value="key"
          class="text-(length:--set-text) leading-[1.35]"
          :data-testid="`programmes-tab-${key}`"
          >{{ label }}</TabsTrigger
        >
      </TabsList>
      <InlineMessage
        v-if="store.offline"
        tone="info"
        class="mt-4"
        data-testid="programmes-offline"
        >{{ tab === 'order' ? ORDER_OFFLINE : OFFLINE }}</InlineMessage
      >

      <TabsContent value="running" class="pt-2">
        <ul v-if="live.length" aria-label="Started" data-testid="programmes-running">
          <li
            v-for="r in live"
            :key="r.tracker"
            class="border-b border-line"
            data-testid="programme-run"
            :data-state="r.run.status"
          >
            <a
              :href="programmeHref(r.tracker)"
              class="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-3.5 text-ink no-underline"
            >
              <span
                :class="NAME"
                class="col-start-1 group-hover:underline group-hover:decoration-2 group-hover:underline-offset-3"
                >{{ r.run.name }}</span
              >
              <span :class="META" class="col-start-1"
                ><b class="font-semibold text-ink">{{ r.line.lead }}</b> {{ r.line.rest }}</span
              >
              <ChevronRight
                :size="22"
                :stroke-width="1.5"
                class="col-start-2 row-span-2 row-start-1 text-ink-secondary"
                aria-hidden="true"
              />
            </a>
          </li>
        </ul>
        <p v-else-if="store.library" :class="META" class="py-3.5" data-testid="programmes-running">
          No programme is running. Start one from the Library.
        </p>
      </TabsContent>

      <TabsContent value="order" class="pt-2">
        <OrderTab />
      </TabsContent>

      <TabsContent value="library" class="pt-2">
        <div data-testid="programmes-library">
          <InlineMessage v-if="libraryNote" :tone="libraryNote.tone" class="mt-2">{{
            libraryNote.text
          }}</InlineMessage>
          <p
            v-if="store.library?.length === 0"
            :class="META"
            class="py-3.5"
            data-testid="library-empty"
          >
            The library is empty. Build one, or add one on the Add tab.
          </p>
          <ul v-else aria-label="Library">
            <li
              v-for="p in store.library ?? []"
              :key="p.id"
              class="flex flex-col gap-3 border-b border-line py-4"
              :class="[
                opened?.id === p.id && 'gap-5',
                landing?.id === p.id && [
                  'relative isolate motion-safe:animate-land-in',
                  'before:absolute before:inset-y-0 before:-right-4 before:-left-4 before:-z-10 before:rounded-md before:bg-tile',
                  'motion-safe:before:transition-opacity motion-safe:before:duration-600 motion-safe:before:ease-out',
                  landing.settled && 'before:opacity-0',
                ],
              ]"
              data-testid="library-programme"
              :data-programme="p.id"
              :data-landing="landing?.id === p.id ? (landing.settled ? 'settled' : '') : undefined"
            >
              <div>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2
                    :id="`${headingId}-${p.id}`"
                    :class="NAME"
                    class="focus:outline-none"
                    tabindex="-1"
                  >
                    {{ p.name }}
                  </h2>
                  <Chip v-if="session.isAdmin && p.shared" data-testid="library-shared"
                    >Published</Chip
                  >
                </div>
                <p :class="META">{{ factsLine(p) }}</p>
                <p
                  v-if="p.description"
                  class="body mt-1 max-w-[60ch] text-(length:--set-text) leading-[1.45] text-ink"
                >
                  {{ p.description }}
                </p>
              </div>
              <div
                v-if="opened?.id !== p.id"
                class="flex flex-wrap gap-2 folded:grid"
                :class="
                  session.isAdmin
                    ? 'folded:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] folded:[&>*:first-child]:col-span-2'
                    : 'folded:grid-cols-2'
                "
              >
                <Button
                  aria-expanded="false"
                  :disabled="store.offline"
                  data-testid="library-start"
                  @click="openStart(p)"
                  ><Play :stroke-width="1.5" />Preview and start</Button
                >
                <a
                  :href="editProgrammeHref(p.id)"
                  :class="buttonVariants({ variant: 'quiet' })"
                  data-slot="button"
                  data-testid="library-edit"
                  ><Pencil :stroke-width="1.5" />Edit</a
                >
                <Button
                  variant="quiet"
                  :disabled="store.offline"
                  data-testid="library-duplicate"
                  @click="duplicate(p)"
                  ><Copy :stroke-width="1.5" />Duplicate</Button
                >
                <Button
                  variant="quiet"
                  :disabled="store.offline"
                  data-testid="library-delete"
                  @click="remove(p)"
                  ><Trash2 :stroke-width="1.5" />Remove</Button
                >
                <Menu v-if="session.isAdmin">
                  <template #trigger>
                    <IconButton
                      :label="`More for ${p.name}`"
                      :disabled="store.offline"
                      class="size-(--set-control) [&_svg]:size-(--set-icon)"
                      data-testid="library-more"
                      ><Ellipsis
                    /></IconButton>
                  </template>
                  <template v-if="p.shared">
                    <MenuItem data-testid="library-publish-again" @select="openPublish(p)"
                      ><template #icon><RefreshCw /></template>Publish again</MenuItem
                    >
                    <MenuItem data-testid="library-unpublish" @select="unpublish(p)"
                      ><template #icon><EyeOff /></template>Unpublish</MenuItem
                    >
                  </template>
                  <MenuItem v-else data-testid="library-publish" @select="openPublish(p)"
                    ><template #icon><Share /></template>Publish</MenuItem
                  >
                </Menu>
              </div>
              <StartProgramme v-else :start="programmeStart" :labelledby="`${headingId}-${p.id}`" />
            </li>
          </ul>
        </div>
      </TabsContent>

      <TabsContent value="reference" class="pt-2">
        <div data-testid="shared-library">
          <InlineMessage v-if="referenceNote" tone="error" class="mt-2">{{
            referenceNote
          }}</InlineMessage>
          <p :class="META" class="border-b border-line py-3">{{ SHARED_LEAD }}</p>
          <p v-if="store.shared?.length === 0" :class="META" class="py-3.5">
            No reference programmes yet.
          </p>
          <ul v-else-if="store.shared" aria-label="Reference">
            <li
              v-for="p in store.shared"
              :key="p.id"
              class="flex flex-col gap-3 border-b border-line py-4"
              data-testid="shared-programme"
              :data-shared="p.id"
            >
              <div>
                <h2 :class="NAME">{{ p.name }}</h2>
                <p :class="META">{{ factsLine(p) }}</p>
                <p
                  v-if="p.description"
                  class="body mt-1 max-w-[60ch] text-(length:--set-text) leading-[1.45] text-ink"
                >
                  {{ p.description }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2 folded:grid folded:grid-cols-2">
                <Button
                  :disabled="store.offline"
                  data-testid="shared-preview-open"
                  aria-haspopup="dialog"
                  @click="openPreview(p)"
                  ><Eye :stroke-width="1.5" />Preview</Button
                >
                <Button
                  :disabled="store.offline"
                  data-testid="shared-copy"
                  :data-copied="copied.has(p.id) || undefined"
                  @click="copyShared(p)"
                >
                  <template v-if="copied.has(p.id)"
                    ><Check :stroke-width="1.5" />{{ COPIED_LABEL }}</template
                  >
                  <template v-else><CopyPlus :stroke-width="1.5" />Copy to library</template>
                </Button>
              </div>
            </li>
          </ul>
        </div>
      </TabsContent>

      <TabsContent value="add">
        <AddProgramme :add="add" />
      </TabsContent>
    </Tabs>
    <PublishDialog
      v-if="publishing"
      v-model:open="publishOpen"
      :programme-id="publishing.id"
      :preview="publishing.preview"
      @published="onPublished"
    />
    <SharedPreviewDialog
      v-if="previewing"
      v-model:open="previewOpen"
      :preview="previewing"
      :warning="previewWarning"
      :error="previewError"
      :busy="previewBusy"
      :offline="store.offline"
      @copy="copyFromPreview"
    />
  </div>
</template>
