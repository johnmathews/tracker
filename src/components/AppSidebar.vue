<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount } from 'vue'
import {
  Check,
  CircleUserRound,
  LayersPlus,
  LibraryBig,
  MessageCircle,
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
import { NEW_TRACKER_HREF, PROGRAMMES_HREF, settingsHref } from '@/lib/routes'
import { Sidebar, SidebarGroup, SidebarItem } from '@/components/ui/sidebar'
import {
  focusSidebarToggle,
  sidebarByKeyboard,
  sidebarOpen,
  sidebarToggle,
} from '@/composables/sidebar'
import { useDeleteTracker } from '@/composables/deleteTracker'
import { restOnTracker } from '@/composables/screenSprint'
import { useTrackerLinks } from '@/composables/trackerLinks'
import { useTrackerOnShow } from '@/composables/trackerOnShow'

const store = usePlannerStore()
const session = useSessionStore()
const trackers = useTrackersStore()
const deleteTracker = useDeleteTracker()
/** The tracker on show (K115): the one its group acts on, followed as the screens move. */
const { onShow, show } = useTrackerOnShow()
const links = useTrackerLinks(() => onShow.value)
const here = computed(() => trackers.shown.find((t) => t.id === onShow.value) ?? null)

// A page with no week (Settings, Profile) takes the sidebar away: it is closed when it comes back.
onBeforeUnmount(() => {
  sidebarOpen.value = false
})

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
 * Where focus goes as the sidebar closes. Closed by Close, Escape or the scrim, back to Menu if
 * the keyboard opened it. Closed by an item, where that item puts it: Edit plan or Done by the
 * keyboard to the Menu in sight (the band's or the line's, which swap); a page, or a press,
 * nowhere from here.
 */
let picked: { keyboard: boolean; toToggle: boolean } | null = null
function onCloseAutoFocus(event: Event): void {
  event.preventDefault()
  const back = picked ? picked.toToggle && picked.keyboard : sidebarByKeyboard.value
  picked = null
  if (back) focusSidebarToggle()
}
function pick(ev: MouseEvent, toToggle = false): void {
  picked = { keyboard: ev.detail === 0, toToggle }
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
 * Delete tracker for the tracker on show, asked first (K122). Once it has gone the page rests on
 * the tracker that takes its screen, the next or else the one before, and focus goes to Menu.
 */
async function deleteHere(ev: MouseEvent): Promise<void> {
  const tracker = here.value
  pick(ev)
  const button = sidebarToggle()
  if (!tracker || !button) return
  const ids = trackers.shown.map((t) => t.id)
  const at = ids.indexOf(tracker.id)
  const near = ids[at + 1] ?? ids[at - 1] ?? null
  await deleteTracker(tracker, button, () => {
    if (near !== null && trackers.shown.some((t) => t.id === near)) {
      restOnTracker(near)
      show(near)
    }
    return sidebarToggle()
  })
}
</script>

<!--
  The sidebar (K369, mockup 261221-sidebar): Menu at the week band's start, or Edit plan's line's,
  opens it over the week. Three groups by what they act on (John, 2026-12-21): the tracker on show,
  under its name (Add exercise, Edit plan or Finish editing, Delete tracker); every tracker,
  "Trackers" (New tracker, Programmes library); and the person, pinned to the foot with no heading
  on screen ("You" for a screen reader, K372): Ask, Progress, Settings, Print…, Profile, last.
  Picking an item closes it. Ask shows only once the API answers questions; Add exercise only for a
  tracker that takes one (not a programme's); Progress only for a tracker with a Work page, and
  Programme for a programme's. Full screen has no item: F still works. The keys stay, each shown
  at its item's end: A, E, P on Programmes library (K178; Print… has none, ⌘P is the browser's)
  and S; M opens and closes the sidebar (K372). On a short screen each tracker's line has its own
  Menu, which opens the sidebar for that tracker (K374).
-->
<template>
  <Sidebar
    v-model:open="sidebarOpen"
    :named="store.iconNames"
    toggle-key="m"
    @close-auto-focus="onCloseAutoFocus"
  >
    <SidebarGroup v-if="here" :label="here.name">
      <SidebarItem v-if="links.addLabel.value" keys="A" data-testid="sidebar-add" @select="add"
        ><template #icon><Plus /></template>{{ links.addWords.value }}</SidebarItem
      >
      <SidebarItem keys="E" data-testid="sidebar-edit-plan" @select="toggleEditPlan"
        ><template #icon><Check v-if="store.configMode" /><Pencil v-else /></template
        >{{ store.configMode ? 'Finish editing' : 'Edit plan' }}</SidebarItem
      >
      <SidebarItem
        :aria-label="`Delete tracker, ${here.name}`"
        :data-testid="`sidebar-delete-${here.id}`"
        @select="deleteHere"
        ><template #icon><Trash2 /></template>Delete tracker</SidebarItem
      >
    </SidebarGroup>
    <SidebarGroup label="Trackers">
      <SidebarItem :href="NEW_TRACKER_HREF" data-testid="sidebar-new-tracker" @select="pick"
        ><template #icon><LayersPlus /></template>New tracker</SidebarItem
      >
      <SidebarItem :href="PROGRAMMES_HREF" keys="P" data-testid="sidebar-programmes" @select="pick"
        ><template #icon><LibraryBig /></template>Programmes library</SidebarItem
      >
    </SidebarGroup>
    <template #foot>
      <SidebarGroup label="You" label-hidden>
        <SidebarItem
          v-if="session.ask === true"
          href="#/ask"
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
        <SidebarItem :href="settingsHref()" keys="S" data-testid="sidebar-settings" @select="pick"
          ><template #icon><SlidersHorizontal /></template>Settings</SidebarItem
        >
        <SidebarItem data-testid="sidebar-print" @select="print"
          ><template #icon><Printer /></template>Print…</SidebarItem
        >
        <SidebarItem
          href="#/profile"
          :detail="session.user ?? undefined"
          data-testid="sidebar-profile"
          @select="pick"
          ><template #icon><CircleUserRound /></template>Profile</SidebarItem
        >
      </SidebarGroup>
    </template>
  </Sidebar>
</template>
