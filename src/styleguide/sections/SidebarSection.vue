<script setup lang="ts">
import { ref } from 'vue'
import {
  CircleUserRound,
  LayersPlus,
  LibraryBig,
  Menu,
  MessageCircle,
  Palette,
  Pencil,
  Plus,
  Printer,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import { Sidebar, SidebarGroup, SidebarItem, SidebarRest } from '@/components/ui/sidebar'
import StateExample from '../parts/StateExample.vue'

const open = ref(false)
/** Opened as on Today: Ask alone in the first group, and no Delete tracker. */
const today = ref(false)
/** Opened as on a programme's tracker (K511, K512): Add activity, Edit programme and Programme. */
const programme = ref(false)

function openAs(screen: 'tracker' | 'today' | 'programme') {
  today.value = screen === 'today'
  programme.value = screen === 'programme'
  open.value = true
}
</script>

<!-- The app's sidebar (components/Sidebar/preview.html) behind Menu, as on the week band: the
     tracker's group under its name, Manage trackers, and the person's at the foot with no heading
     on screen ("You" for a screen reader, K372). P is on Programmes library and Print… has no key
     (K373). The second Menu opens it as on Today: the first group keeps four items' height
     (`rows`) and SidebarRest stands in for Delete tracker, so Manage trackers is at the same
     height in both (K441). The third opens it as on a programme (K511, K512). Press Menu to open it; M inside it, Close, Escape, the scrim or any
     item closes it. The items go nowhere here. On a short screen (a phone on its side, 540px tall
     or less) it opens 700px wide with a column per group and 44px items (K374), from the `low`
     variant, so a window that short shows it. -->
<template>
  <div class="flex flex-col gap-8">
    <StateExample state="Closed (press Menu to open it from the left)">
      <div id="sg-sidebar-closed" class="flex w-full">
        <IconButton
          label="Menu"
          size="week"
          name="Menu"
          aria-haspopup="dialog"
          aria-keyshortcuts="M"
          :aria-expanded="open && !today && !programme ? 'true' : 'false'"
          class="text-ink-secondary hover:text-ink"
          @click="openAs('tracker')"
          ><Menu
        /></IconButton>
      </div>
    </StateExample>
    <StateExample state="On Today: Manage trackers at the same height">
      <div id="sg-sidebar-today" class="flex w-full">
        <IconButton
          label="Menu on Today"
          size="week"
          name="Menu"
          aria-haspopup="dialog"
          :aria-expanded="open && today ? 'true' : 'false'"
          class="text-ink-secondary hover:text-ink"
          @click="openAs('today')"
          ><Menu
        /></IconButton>
      </div>
    </StateExample>
    <StateExample state="On a programme: Add activity, Edit programme and Programme">
      <div id="sg-sidebar-programme" class="flex w-full">
        <IconButton
          label="Menu on a programme"
          size="week"
          name="Menu"
          aria-haspopup="dialog"
          :aria-expanded="open && programme ? 'true' : 'false'"
          class="text-ink-secondary hover:text-ink"
          @click="openAs('programme')"
          ><Menu
        /></IconButton>
      </div>
    </StateExample>
    <StateExample state="A phone on its side (540px tall or less): 700px wide, a column per group">
      <p id="sg-sidebar-short" class="caption max-w-[60ch] text-ink-secondary">
        Turn a phone on its side, or make the window 540px tall or less, then press Menu: the three
        groups stand side by side with a line between, each item 44px tall, so every item is in
        sight.
      </p>
    </StateExample>
  </div>
  <Sidebar v-model:open="open" named :toggle-keys="['m', 'q']">
    <SidebarGroup
      :label="today ? 'Today' : programme ? 'Kettlebells' : 'Strength & Mobility'"
      :rows="4"
    >
      <SidebarItem v-if="!today" keys="A" @select="open = false"
        ><template #icon><Plus /></template
        >{{ programme ? 'Add activity' : 'Add exercise' }}</SidebarItem
      >
      <SidebarItem v-if="!today" keys="E" @select="open = false"
        ><template #icon><Pencil /></template
        >{{ programme ? 'Edit programme' : 'Edit tracker' }}</SidebarItem
      >
      <SidebarItem keys="C" @select="open = false"
        ><template #icon><MessageCircle /></template>Ask</SidebarItem
      >
      <SidebarItem v-if="!today" @select="open = false"
        ><template #icon><TrendingUp /></template
        >{{ programme ? 'Programme' : 'Progress' }}</SidebarItem
      >
    </SidebarGroup>
    <SidebarGroup label="Manage trackers">
      <SidebarItem keys="T" @select="open = false"
        ><template #icon><LayersPlus /></template>New tracker</SidebarItem
      >
      <SidebarItem keys="R" @select="open = false"
        ><template #icon><Palette /></template>Customise trackers</SidebarItem
      >
      <SidebarItem keys="P" @select="open = false"
        ><template #icon><LibraryBig /></template>Programmes library</SidebarItem
      >
      <SidebarItem v-if="!today" keys="D" @select="open = false"
        ><template #icon><Trash2 /></template>Delete tracker</SidebarItem
      >
    </SidebarGroup>
    <SidebarRest v-if="today" :rows="1" />
    <template #foot>
      <SidebarGroup label="You" label-hidden>
        <SidebarItem @select="open = false"
          ><template #icon><Printer /></template>Print…</SidebarItem
        >
        <SidebarItem keys="S" @select="open = false"
          ><template #icon><SlidersHorizontal /></template>Settings</SidebarItem
        >
        <SidebarItem detail="alex@example.com" @select="open = false"
          ><template #icon><CircleUserRound /></template>Profile</SidebarItem
        >
      </SidebarGroup>
    </template>
  </Sidebar>
</template>
