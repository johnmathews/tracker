<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, watch } from 'vue'
import {
  Check,
  CircleUserRound,
  House,
  LayersPlus,
  LibraryBig,
  MessageCircle,
  Palette,
  Pencil,
  Plus,
  Printer,
  TrendingUp,
  SlidersHorizontal,
  Trash2,
} from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useTrackersStore } from '@/stores/trackers'
import {
  CUSTOMISE_TRACKERS_HREF,
  ASK_HREF,
  HOME_HREF,
  NEW_TRACKER_HREF,
  PROGRAMMES_HREF,
  settingsHref,
} from '@/lib/routes'
import { TODAY_NAME, TODAY_SCREEN } from '@/lib/screens'
import { Sidebar, SidebarGroup, SidebarItem, SidebarRest } from '@/components/ui/sidebar'
import {
  SIDEBAR_KEYS,
  focusBeforeSidebar,
  focusSidebarToggle,
  sidebarByKeyboard,
  sidebarOpen,
  sidebarHasFocus,
  sidebarReturn,
  sidebarToggle,
} from '@/composables/sidebar'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { SHORT } from '@/lib/folded'
import { useDeleteTracker } from '@/composables/deleteTracker'
import { restOnTracker, screenInView } from '@/composables/screenSprint'
import { dropPointerFocus, useShortcuts } from '@/composables/shortcuts'
import { useTrackerLinks } from '@/composables/trackerLinks'
import { useTrackerOnShow } from '@/composables/trackerOnShow'

const props = defineProps<{
  /**
   * The page it opens over, where that isn't the week (K398): what acts on a tracker is left out,
   * Home and Ask come first, and the page's own item is marked.
   */
  page?: string
}>()

const store = usePlannerStore()
const session = useSessionStore()
const trackers = useTrackersStore()
const deleteTracker = useDeleteTracker()
/** The tracker on show (K115): the one its group acts on, followed as the screens move. */
const { onShow, screen, show } = useTrackerOnShow()
const links = useTrackerLinks(() => onShow.value)
const here = computed(() =>
  props.page ? null : (trackers.shown.find((t) => t.id === onShow.value) ?? null),
)

/**
 * The first group's place is as tall as the most a tracker has (Add exercise, Edit tracker, Ask and
 * Progress), so Manage trackers under it is at one height on every screen (K441).
 */
const FIRST_ROWS = 4
/** What this screen lacks after it: Delete tracker with no tracker on show, Print… off the week. */
const missing = computed(() => (here.value ? 0 : 1) + (props.page ? 1 : 0))

// The week has its own, and the other pages share one: it is closed when the page changes.
onBeforeUnmount(() => {
  sidebarOpen.value = false
})
watch(
  () => props.page,
  () => {
    sidebarOpen.value = false
  },
)

/**
 * Work's page is Progress in the sidebar, with Work's chart icon (John, 2026-12-22, K372); a
 * programme's stays Programme.
 */
const progress = computed(() => {
  const work = links.work.value
  if (!work) return null
  return work.name === 'Work'
    ? { href: work.href, name: 'Progress', label: `Progress of ${here.value?.name ?? ''}` }
    : { href: work.href, name: work.name, label: work.label }
})

/**
 * Where focus goes as the sidebar closes. Closed by Close, Escape, the scrim or a page's shortcut,
 * back to Menu if the keyboard pressed it, or where it was before M or Q (K376), unless a dialog
 * the shortcut opened has it by then. Closed by an item, where that item puts it: Edit plan or Save by the
 * keyboard to the Menu in sight (the band's or the line's, which swap); a page, or a press,
 * nowhere from here. The item of the page on screen opens nothing, so it closes as by hand.
 */
let picked: { keyboard: boolean; toToggle: boolean } | null = null
function onCloseAutoFocus(event: Event): void {
  event.preventDefault()
  const item = picked
  picked = null
  if (item) {
    if (item.toToggle && item.keyboard) focusSidebarToggle()
    return
  }
  const at = document.activeElement
  if (at && at !== document.body && !at.closest('[data-slot="sidebar"]')) return
  if (sidebarByKeyboard.value) focusSidebarToggle()
  else focusBeforeSidebar()
}
function pick(ev: MouseEvent, toToggle = false): void {
  const stays = (ev.currentTarget as Element | null)?.getAttribute('aria-current') === 'page'
  picked = stays ? null : { keyboard: ev.detail === 0, toToggle }
  sidebarOpen.value = false
}

function add(ev: MouseEvent): void {
  pick(ev)
  links.add()
}

function toggleEditPlan(ev: MouseEvent): void {
  pick(ev, true)
  store.setConfigMode(!store.configMode)
}

function print(ev: MouseEvent): void {
  pick(ev)
  // Once the sidebar has gone from the page, so the dialog's focus trap has let go.
  void nextTick(() => window.print())
}

/**
 * Delete tracker for the tracker on show, asked first (K122). Focus goes back to `from` when it is
 * kept. Once it has gone the page rests on the tracker that takes its screen, the next or else the
 * one before, and focus goes to Menu.
 */
async function deleteHere(from: HTMLElement | null, focusAfter: boolean): Promise<void> {
  const tracker = here.value!
  const ids = trackers.shown.map((t) => t.id)
  const at = ids.indexOf(tracker.id)
  const near = ids[at + 1] ?? ids[at - 1] ?? null
  await deleteTracker(tracker, from, () => {
    if (near !== null && trackers.shown.some((t) => t.id === near)) {
      restOnTracker(near)
    }
    return focusAfter ? sidebarToggle() : null
  })
}
function deleteByItem(ev: MouseEvent): void {
  pick(ev)
  void deleteHere(sidebarToggle(), true)
}

/**
 * D (K383): the same question, for the tracker on show; on a short screen, the one in the window
 * (K284). Focus goes back to where the keyboard had it, and nowhere if it was nowhere, so no ring
 * comes up on Menu (K376).
 */
const short = useMediaQuery(SHORT)
useShortcuts(() => ({
  d: () => {
    const inView = short.value ? screenInView()?.dataset.tracker : undefined
    if (inView) show(inView)
    if (!here.value) return false
    dropPointerFocus()
    const focused = sidebarHasFocus() ? sidebarReturn() : document.activeElement
    const from = focused instanceof HTMLElement && focused !== document.body ? focused : null
    void deleteHere(from, from !== null)
    return true
  },
}))
</script>

<!--
  The sidebar (K369, mockup 261221-sidebar): Menu at the week band's start, or Edit plan's line's,
  opens it over the week. Three groups (John, 2026-12-22, K375): the tracker on show, under its
  name (Add exercise, or a programme's Add activity, K511; Edit tracker, or a programme's Edit programme, K512, or Finish editing; Ask, Progress); "Manage trackers" (New tracker,
  Customise trackers, Programmes library, Delete tracker, for the one on show); and the person, pinned to the foot with
  no heading on screen ("You" for a screen reader, K372): Print…, Settings, Profile, last.
  Picking an item closes it. Ask shows only once the API answers questions; Add on every
  tracker but a programme's that has ended; Progress only for a tracker with a Work page, and
  Programme for a programme's. Full screen has no item: F still works. The keys stay, each shown
  at its item's end: A, E, C on Ask, T on New tracker, R on Customise trackers, D on Delete tracker (K383), P on Programmes
  library (K178) and S; Print… has none, ⌘P is the browser's. Each works with the sidebar open,
  which closes first; M or Q opens and closes it (K372, K376), and ? lists them all (K383). On a
  short screen each tracker's line has its own Menu, which opens the sidebar for that tracker (K374).
  On every other page (`page`, K398) it leaves out what acts on a tracker and Print…: "Go to" (Home,
  Ask), "Manage trackers" (New tracker, Customise trackers, Programmes library) and the foot, the page's own item on
  the tile. On Today the first group is "Today", with Ask in it, or only its place while Ask is off.
  Manage trackers is at the same height on every screen (K441, mockup 261229-sidebar-steady).
-->
<template>
  <Sidebar
    v-model:open="sidebarOpen"
    :named="store.iconNames"
    :toggle-keys="SIDEBAR_KEYS"
    @close-auto-focus="onCloseAutoFocus"
  >
    <SidebarGroup v-if="here" :label="here.name" :rows="FIRST_ROWS">
      <SidebarItem v-if="links.addLabel.value" keys="A" data-testid="sidebar-add" @select="add"
        ><template #icon><Plus /></template>{{ links.addWords.value }}</SidebarItem
      >
      <SidebarItem keys="E" data-testid="sidebar-edit-plan" @select="toggleEditPlan"
        ><template #icon><Check v-if="store.configMode" /><Pencil v-else /></template
        >{{ store.configMode ? 'Finish editing' : links.editWords.value }}</SidebarItem
      >
      <SidebarItem
        v-if="session.ask === true"
        :href="ASK_HREF"
        keys="C"
        data-testid="sidebar-ask"
        @select="pick"
        ><template #icon><MessageCircle /></template>Ask</SidebarItem
      >
      <SidebarItem
        v-if="progress"
        :href="progress.href"
        :aria-label="progress.label"
        data-testid="sidebar-progress"
        @select="pick"
        ><template #icon><TrendingUp /></template>{{ progress.name }}</SidebarItem
      >
    </SidebarGroup>
    <SidebarGroup v-else-if="page" label="Go to" :rows="FIRST_ROWS">
      <SidebarItem :href="HOME_HREF" keys="H" data-testid="sidebar-home" @select="pick"
        ><template #icon><House /></template>Home</SidebarItem
      >
      <SidebarItem
        v-if="session.ask === true"
        :href="ASK_HREF"
        keys="C"
        :current="page === 'ask'"
        data-testid="sidebar-ask"
        @select="pick"
        ><template #icon><MessageCircle /></template>Ask</SidebarItem
      >
    </SidebarGroup>
    <!-- Today, or a week with no trackers. -->
    <SidebarGroup
      v-else
      :label="screen === TODAY_SCREEN ? TODAY_NAME : 'Go to'"
      :rows="FIRST_ROWS"
      :empty="session.ask !== true"
    >
      <SidebarItem :href="ASK_HREF" keys="C" data-testid="sidebar-ask" @select="pick"
        ><template #icon><MessageCircle /></template>Ask</SidebarItem
      >
    </SidebarGroup>
    <SidebarGroup label="Manage trackers">
      <SidebarItem
        :href="NEW_TRACKER_HREF"
        keys="T"
        data-testid="sidebar-new-tracker"
        @select="pick"
        ><template #icon><LayersPlus /></template>New tracker</SidebarItem
      >
      <SidebarItem
        :href="CUSTOMISE_TRACKERS_HREF"
        keys="R"
        :current="page === 'customise-trackers'"
        data-testid="sidebar-customise-trackers"
        @select="pick"
        ><template #icon><Palette /></template>Customise trackers</SidebarItem
      >
      <SidebarItem
        :href="PROGRAMMES_HREF"
        keys="P"
        :current="page === 'programmes'"
        data-testid="sidebar-programmes"
        @select="pick"
        ><template #icon><LibraryBig /></template>Programmes library</SidebarItem
      >
      <SidebarItem
        v-if="here"
        keys="D"
        :data-testid="`sidebar-delete-${here.id}`"
        @select="deleteByItem"
        ><template #icon><Trash2 /></template>Delete tracker
        <span class="sr-only">{{ here.name }}</span></SidebarItem
      >
    </SidebarGroup>
    <SidebarRest v-if="missing" :rows="missing" />
    <template #foot>
      <SidebarGroup label="You" label-hidden>
        <SidebarItem v-if="!page" data-testid="sidebar-print" @select="print"
          ><template #icon><Printer /></template>Print…</SidebarItem
        >
        <SidebarItem
          :href="settingsHref()"
          keys="S"
          :current="page === 'settings'"
          data-testid="sidebar-settings"
          @select="pick"
          ><template #icon><SlidersHorizontal /></template>Settings</SidebarItem
        >
        <SidebarItem
          href="#/profile"
          :detail="session.user ?? undefined"
          :current="page === 'profile'"
          data-testid="sidebar-profile"
          @select="pick"
          ><template #icon><CircleUserRound /></template>Profile</SidebarItem
        >
      </SidebarGroup>
    </template>
  </Sidebar>
</template>
