<script setup lang="ts">
import { provide } from 'vue'
import { LABEL_COLUMN } from '@/lib/labelColumn'

// The fields inside sit beside their labels, as on an activity's page (K321).
provide(LABEL_COLUMN, true)
</script>

<!-- A style-guide example's frame for the label column (K321): what ItemPage provides. -->
<template>
  <div class="flex w-full max-w-[560px] flex-col gap-2"><slot /></div>
</template>
