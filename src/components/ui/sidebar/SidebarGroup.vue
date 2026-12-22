<script setup lang="ts">
import { useId } from 'vue'
import { sidebarHeadingVariants, sidebarSpaceVariants } from '.'

defineProps<{
  /** The group's heading: what its items act on ("Strength & Mobility", "Manage trackers", "You"). */
  label: string
  /** No heading on screen: the label names the list for a screen reader only (the foot's, K372). */
  labelHidden?: boolean
}>()

defineSlots<{
  /** The group's SidebarItems. */
  default: () => unknown
}>()

const id = useId()
</script>

<!--
  A group of the sidebar's items under its heading, a list a screen reader names by it. With
  `labelHidden` there is no heading on screen, and the label names the list alone.
-->
<template>
  <div data-slot="sidebar-group" class="group/sidebar-group contents short:block">
    <div v-if="!labelHidden" aria-hidden="true" :class="sidebarSpaceVariants()"></div>
    <p v-if="!labelHidden" :id="id" data-slot="sidebar-heading" :class="sidebarHeadingVariants()">
      {{ label }}
    </p>
    <ul
      :aria-labelledby="labelHidden ? undefined : id"
      :aria-label="labelHidden ? label : undefined"
      class="m-0 grid flex-none list-none grid-cols-[minmax(0,1fr)] gap-0.5 p-0"
    >
      <slot />
    </ul>
  </div>
</template>
