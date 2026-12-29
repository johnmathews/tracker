<script setup lang="ts">
import { computed, inject, onMounted, useId, useTemplateRef, watch } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { FOLDED } from '@/lib/folded'
import { settingsHref, settingsTabsFor, type SettingsTab } from '@/lib/routes'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import AppPageHead from '@/components/AppPageHead.vue'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import SettingsAppearance from '@/components/settings/SettingsAppearance.vue'
import SettingsData from '@/components/settings/SettingsData.vue'
import SettingsLabs from '@/components/settings/SettingsLabs.vue'
import { useDataFile } from '@/composables/dataFile'
import ConnectionsSection from '@/components/ConnectionsSection.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'

/** The tabs' names (K119): the same words as their sections' headings. */
const TAB_NAMES: Record<SettingsTab, string> = {
  appearance: 'Appearance',
  'daily-goal': 'Daily goal',
  data: 'Your data',
  connections: 'Connections',
  labs: 'Labs',
}

const store = usePlannerStore()
const session = useSessionStore()
const heading = useTemplateRef<InstanceType<typeof AppPageHead>>('heading')
const headingId = useId()
const ids = {
  look: useId(),
  dailyGoal: useId(),
  data: useId(),
  connections: useId(),
  labs: useId(),
}

/**
 * In the PageDialog on a laptop (K339): the dialog's head holds the title and ×, so there is no
 * arrow back and no `<h1>`; the tabs are upright down the left and the open tab's section scrolls
 * beside them. Folded, it is a page. A window that narrows to folded with the dialog open keeps
 * the dialog, its tabs back in a row.
 */
const inDialog = inject(PAGE_DIALOG, null) !== null
const folded = useMediaQuery(FOLDED)
const upright = computed(() => inDialog && !folded.value)
/**
 * A section: on the page a row, its heading in the week's name column and its settings beside it;
 * in the dialog its heading over its settings, 24u apart (mockup 261218-settings-profile-modals).
 */
const sectionClass = computed(() =>
  upright.value
    ? 'flex flex-col gap-[calc(var(--u)*24)] pt-[calc(var(--u)*12)] pb-(--set-sec-y)'
    : 'grid grid-cols-[var(--grid-name-w)_minmax(0,1fr)] items-start py-(--set-sec-y) folded:flex folded:flex-col folded:items-stretch folded:gap-4',
)
const root = useTemplateRef<HTMLElement>('root')
/** The dialog's part that scrolls: back at its top on each tab. */
const part = useTemplateRef<HTMLElement>('part')

// Arriving on the page moves focus to its heading, so a screen reader starts at the top. In the
// dialog it goes to the open tab, so the arrow keys move between the tabs at once.
onMounted(() => {
  if (heading.value) heading.value.focus()
  else root.value?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
})

/**
 * The open tab (K119), which the address names. Choosing one writes its address in place of the
 * current one, so a reload keeps the tab and the browser's Back still leaves the page. A guest has
 * no Connections tab (the visitor demo): its address opens the first tab.
 */
const tab = defineModel<SettingsTab>('tab', { required: true })
const tabs = computed(() => settingsTabsFor(session.isGuest))
const openTab = computed({
  get: () => (tabs.value.includes(tab.value) ? tab.value : tabs.value[0]!),
  set: (value: string) => {
    const next = tabs.value.find((t) => t === value)
    if (!next || next === tab.value) return
    tab.value = next
    history.replaceState(history.state, '', settingsHref(next))
  },
})
watch(openTab, () => {
  if (part.value) part.value.scrollTop = 0
})

/** Daily goal (K85): the switch reads and sets the store's, which syncs with the account. */
const dailyGoal = computed({
  get: () => store.dailyGoal,
  set: (on: boolean) => store.setDailyGoal(on),
})
const dailyGoalHint = useId()

/** An import waiting for its answer stays while another tab is open. */
const file = useDataFile()
</script>

<!--
  Settings (brand/design-system/project/components/SettingsPage), at #/settings: on a laptop in the
  wide PageDialog (K339), its tabs upright down the left and the open tab's section beside them;
  folded a page with no Header (K52): the page's top line (AppPageHead, K397), then a tab per section
  (K119, the Tabs card):
  Appearance (Week title, Week view, Marks, Rest days and Rest day colour (K218), Press animation
  (K205), then Theme, K136), Daily goal (K85), Your data and Connections (ConnectionsSection) and Labs (Activity sections, Names under the icons, Today's highlight),
  each at #/settings/<tab>. My goals, Your limits and the account are on the Profile page (K106,
  K107). The daily targets are set in Edit plan (K56). Full width in rows like the week (K51): the
  open section's heading in the week's name column, its settings beside it, controls beside their
  words (K53). The tab bar's rule stands in for the row's top rule. Settings
  take effect at once; there is no Save.
-->
<template>
  <div
    ref="root"
    class="flex flex-col"
    :class="inDialog ? 'min-h-0 flex-1' : 'pb-[calc(var(--u)*64)]'"
    :data-page-column="inDialog ? undefined : ''"
    data-slot="settings-page"
    data-testid="settings-page"
    data-noprint
  >
    <AppPageHead v-if="!inDialog" ref="heading" title="Settings" :heading-id="headingId" />

    <Tabs
      v-model="openTab"
      :orientation="upright ? 'vertical' : 'horizontal'"
      :class="
        upright
          ? 'grid min-h-0 flex-1 grid-cols-[calc(var(--u)*208)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]'
          : inDialog && 'min-h-0 flex-1'
      "
    >
      <TabsList
        :aria-labelledby="inDialog ? undefined : headingId"
        :aria-label="inDialog ? 'Settings' : undefined"
        :class="
          upright
            ? 'py-[calc(var(--u)*16)] pl-[max(24px,calc(var(--u)*32))]'
            : inDialog
              ? 'shrink-0 gap-x-[calc(var(--u)*32)] px-4'
              : 'gap-x-[calc(var(--u)*32)]'
        "
      >
        <TabsTrigger
          v-for="t in tabs"
          :key="t"
          :value="t"
          class="text-(length:--set-text) leading-[1.35]"
          :data-testid="`settings-tab-${t}`"
        >
          {{ TAB_NAMES[t] }}
        </TabsTrigger>
      </TabsList>

      <!-- The dialog's part that scrolls, the open tab's section in it; on the page, no box. -->
      <div
        ref="part"
        :data-slot="inDialog ? 'page-dialog-part' : undefined"
        :class="
          inDialog
            ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-[max(24px,calc(var(--u)*32))] pt-[calc(var(--u)*4)] pb-[max(24px,calc(var(--u)*32))] folded:px-4'
            : 'contents'
        "
      >
        <TabsContent value="appearance">
          <section :aria-labelledby="ids.look" :class="sectionClass">
            <h2 :id="ids.look" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Appearance
            </h2>
            <SettingsAppearance />
          </section>
        </TabsContent>

        <TabsContent value="daily-goal">
          <section :aria-labelledby="ids.dailyGoal" :class="sectionClass">
            <h2 :id="ids.dailyGoal" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Daily goal
            </h2>
            <!-- Daily goal (K85): the Switch with its hint under it. -->
            <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
              <Switch
                v-model="dailyGoal"
                label="Daily goal"
                class="-ml-2"
                :aria-describedby="dailyGoalHint"
                data-testid="daily-goal"
              />
              <p
                :id="dailyGoalHint"
                class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
              >
                How many exercises and foods to mark each day. A day that reaches it turns green.
              </p>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="data">
          <section :aria-labelledby="ids.data" :class="sectionClass">
            <h2 :id="ids.data" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Your data
            </h2>
            <SettingsData :file="file" :labelledby="ids.data" />
          </section>
        </TabsContent>

        <TabsContent v-if="!session.isGuest" value="connections">
          <section :aria-labelledby="ids.connections" :class="sectionClass">
            <h2 :id="ids.connections" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Connections
            </h2>
            <ConnectionsSection />
          </section>
        </TabsContent>

        <TabsContent value="labs">
          <section :aria-labelledby="ids.labs" :class="sectionClass">
            <h2 :id="ids.labs" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Labs
            </h2>
            <SettingsLabs />
          </section>
        </TabsContent>
      </div>
    </Tabs>
  </div>
</template>
