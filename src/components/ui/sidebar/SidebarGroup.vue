<script setup lang="ts">
import { useId } from 'vue'
import { sidebarHeadingVariants, sidebarRows, sidebarSpaceVariants } from '.'

defineProps<{
  /** The group's heading: what its items act on ("Strength & Mobility", "Manage trackers", "You"). */
  label: string
  /** No heading on screen: the label names the list for a screen reader only (the foot's, K372). */
  labelHidden?: boolean
  /**
   * The least height, in items: what follows stands where it does when the group has this many
   * (K441). Not on a short screen, where each group is a column.
   */
  rows?: number
  /** Only the group's place, held with nothing in it, for a reader neither. Needs `rows`. */
  empty?: boolean
}>()

defineSlots<{
  /** The group's SidebarItems. */
  default?: () => unknown
}>()

const id = useId()
</script>

<!--
  A group of the sidebar's items under its heading, a list a screen reader names by it. With
  `labelHidden` there is no heading on screen, and the label names the list alone. With `rows` it is
  at least that many items tall, and `empty` holds the place alone.
-->
<template>
  <div
    v-if="empty"
    aria-hidden="true"
    data-slot="sidebar-place"
    class="group/sidebar-group contents low:block"
  >
    <div :class="sidebarSpaceVariants()"></div>
    <p :class="sidebarHeadingVariants()">&nbsp;</p>
    <div class="flex-none low:hidden" :style="{ height: sidebarRows(rows ?? 0) }"></div>
  </div>
  <div v-else data-slot="sidebar-group" class="group/sidebar-group contents low:block">
    <div v-if="!labelHidden" aria-hidden="true" :class="sidebarSpaceVariants()"></div>
    <p v-if="!labelHidden" :id="id" data-slot="sidebar-heading" :class="sidebarHeadingVariants()">
      {{ label }}
    </p>
    <ul
      :aria-labelledby="labelHidden ? undefined : id"
      :aria-label="labelHidden ? label : undefined"
      class="m-0 grid min-h-(--side-held) flex-none list-none grid-cols-[minmax(0,1fr)] content-start gap-0.5 p-0 low:min-h-0"
      :style="{ '--side-held': rows ? sidebarRows(rows) : '0px' }"
    >
      <slot />
    </ul>
  </div>
</template>
