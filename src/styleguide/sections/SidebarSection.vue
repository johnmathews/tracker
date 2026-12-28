<script setup lang="ts">
import { ref } from 'vue'
import {
  CircleUserRound,
  LayersPlus,
  LibraryBig,
  ListOrdered,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import { Sidebar, SidebarGroup, SidebarItem } from '@/components/ui/sidebar'
import StateExample from '../parts/StateExample.vue'

const open = ref(false)
</script>

<!-- The app's sidebar (components/Sidebar/preview.html) behind Menu, as on the week band: the
     tracker's group under its name, Trackers, and the person's at the foot with no heading on
     screen ("You" for a screen reader, K372). P is on Programmes library and Print… has no key
     (K373). Press Menu to open it; M inside it, Close, Escape, the scrim or any item closes it.
     The items go nowhere here. On a short screen (a phone on its side, 540px tall
     or less) it opens 660px wide with a column per group and 44px items (K374), from the `short`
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
          :aria-expanded="open ? 'true' : 'false'"
          class="text-ink-secondary hover:text-ink"
          @click="open = true"
          ><Menu
        /></IconButton>
      </div>
    </StateExample>
    <StateExample state="A phone on its side (540px tall or less): 660px wide, a column per group">
      <p id="sg-sidebar-short" class="caption max-w-[60ch] text-ink-secondary">
        Turn a phone on its side, or make the window 540px tall or less, then press Menu: the three
        groups stand side by side with a line between, each item 44px tall, so every item is in
        sight.
      </p>
    </StateExample>
  </div>
  <Sidebar v-model:open="open" named :toggle-keys="['m', 'q']">
    <SidebarGroup label="Strength & Mobility">
      <SidebarItem keys="A" @select="open = false"
        ><template #icon><Plus /></template>Add exercise</SidebarItem
      >
      <SidebarItem keys="E" @select="open = false"
        ><template #icon><Pencil /></template>Edit plan</SidebarItem
      >
      <SidebarItem @select="open = false"
        ><template #icon><Trash2 /></template>Delete tracker</SidebarItem
      >
    </SidebarGroup>
    <SidebarGroup label="Trackers">
      <SidebarItem @select="open = false"
        ><template #icon><LayersPlus /></template>New tracker</SidebarItem
      >
      <SidebarItem keys="R" @select="open = false"
        ><template #icon><ListOrdered /></template>Arrange trackers</SidebarItem
      >
      <SidebarItem keys="P" @select="open = false"
        ><template #icon><LibraryBig /></template>Programmes library</SidebarItem
      >
    </SidebarGroup>
    <template #foot>
      <SidebarGroup label="You" label-hidden>
        <SidebarItem @select="open = false"
          ><template #icon><MessageCircle /></template>Ask</SidebarItem
        >
        <SidebarItem @select="open = false"
          ><template #icon><TrendingUp /></template>Progress</SidebarItem
        >
        <SidebarItem keys="S" @select="open = false"
          ><template #icon><SlidersHorizontal /></template>Settings</SidebarItem
        >
        <SidebarItem @select="open = false"
          ><template #icon><Printer /></template>Print…</SidebarItem
        >
        <SidebarItem detail="alex@example.com" @select="open = false"
          ><template #icon><CircleUserRound /></template>Profile</SidebarItem
        >
      </SidebarGroup>
    </template>
  </Sidebar>
</template>
