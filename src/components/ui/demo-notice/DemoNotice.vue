<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { textLinkVariants } from '@/components/ui/text-link'
import { demoNoticeVariants } from '.'

const props = defineProps<{
  /** When the account is deleted, already in words: "tomorrow at 21:40" (`untilText`). */
  when: string
  /** The Keep this account button's id. */
  keepId?: string
  class?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  /** Keep this account was pressed: the owner opens the keep dialog. */
  keep: []
}>()
</script>

<!-- A plain paragraph, not a live region: it is there from a demo's first paint. "Keep this
     account" looks like a TextLink but is a button, since it opens a dialog rather than going
     somewhere; it wraps to the next line whole. -->
<template>
  <p data-slot="demo-notice" :class="cn(demoNoticeVariants(), props.class)">
    Demo account, deleted {{ when }}.
    <button
      :id="keepId"
      type="button"
      data-slot="demo-notice-keep"
      :class="cn(textLinkVariants(), 'whitespace-nowrap')"
      @click="emit('keep')"
    >
      Keep this account
    </button>
  </p>
</template>
