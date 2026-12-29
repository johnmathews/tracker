<script setup lang="ts">
import { Menu } from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { openSidebar, sidebarOpen } from '@/composables/sidebar'
import { showTracker } from '@/composables/screenSprint'

const props = defineProps<{
  /**
   * Where it stands: the week band's start (`band`), Edit plan's line's (`bar`), on a short screen
   * a tracker's title line's (`line`, K374), or another page's top line's (`page`, K397).
   */
  place: 'band' | 'bar' | 'line' | 'page'
  /** Names under the icons (K336): "Menu" under the three lines, else in its Tooltip. */
  named: boolean
  /** A title line's tracker, or Today (K432): the sidebar acts on it, so Menu names it the one on show first. */
  tracker?: string
}>()

function onClick(ev: MouseEvent): void {
  if (props.tracker !== undefined) showTracker(props.tracker)
  openSidebar(ev.detail === 0, ev.currentTarget as HTMLElement)
}
</script>

<!--
  Menu (K369, mockup 261221-sidebar): Lucide's menu (three lines) at the week's size, at the left
  end of the week band and of Edit plan's line, and on a short screen of each tracker's title line
  (K374), and of every other page's top line (K397), named "Menu" under it or in its Tooltip. It opens the sidebar (AppSidebar), for its
  line's tracker on a short screen. A press doesn't focus it, as the band's icons don't (K100).
-->
<template>
  <Tooltip text="Menu" :disabled="named">
    <IconButton
      label="Menu"
      size="week"
      :name="named ? 'Menu' : undefined"
      aria-haspopup="dialog"
      aria-keyshortcuts="M Q"
      :aria-expanded="sidebarOpen ? 'true' : 'false'"
      class="text-ink-secondary hover:text-ink"
      data-slot="sidebar-toggle"
      :data-place="place"
      :data-tracker="tracker"
      :data-testid="
        tracker === undefined ? `${place}-sidebar-toggle` : `${place}-sidebar-toggle-${tracker}`
      "
      @mousedown.prevent
      @click="onClick"
      ><Menu
    /></IconButton>
  </Tooltip>
</template>
