<script setup lang="ts">
import { dayText, startLine } from '@/lib/programmes'
import { useProgrammesStore } from '@/stores/programmes'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import { ProgrammeGrid } from '@/components/ui/programme-grid'
import { TextField } from '@/components/ui/text-field'
import type { useProgrammeStart } from '@/composables/programmeStart'
import { LABEL, META, TWO } from './styles'

const props = defineProps<{
  start: ReturnType<typeof useProgrammeStart>
  /** The programme's name, which names the panel. */
  labelledby: string
}>()
const store = useProgrammesStore()
const { opened, form, errors, general, preview, starting, params } = props.start
</script>

<!--
  Preview and start, in place in the library (ProgrammesPage card, K147), framed in ink: the name,
  the start day and the parameters, the server's plan as a live preview, then Start programme.
-->
<template>
  <div
    role="group"
    :aria-labelledby="labelledby"
    class="-mx-4 flex min-w-0 flex-col gap-5 rounded-lg border-2 border-ink p-4 folded:-mx-2 folded:px-2 folded:py-3"
    data-testid="programme-start"
  >
    <div :class="TWO">
      <TextField
        v-model="form.name"
        label="Name"
        hint="You can change it later."
        :error="errors.name"
        autocomplete="off"
        data-testid="start-name"
      />
      <TextField
        v-model="form.start"
        type="date"
        label="Start"
        :min="store.today ?? undefined"
        :hint="
          store.today
            ? `Today, ${dayText(store.today)}, or any later day. Week 1 starts on its Monday.`
            : 'Week 1 starts on its Monday.'
        "
        :error="errors.start"
        data-testid="start-date"
      />
      <TextField
        v-for="[key, param] in params"
        :key="key"
        v-model="form.params[key]"
        :label="`${param.label} in ${param.unit}`"
        :hint="`Default: ${param.default}.`"
        :error="errors[key]"
        inputmode="decimal"
        autocomplete="off"
        data-testid="start-param"
        :data-param="key"
      />
    </div>
    <div class="flex min-w-0 flex-col gap-1" data-testid="start-preview">
      <h3 :class="LABEL">Preview</h3>
      <template v-if="preview">
        <p :class="META">{{ startLine(preview) }}</p>
        <ProgrammeGrid
          class="mt-2"
          :grid="preview.grid"
          :kind="opened!.kind"
          mode="start"
          label="Preview"
        />
      </template>
    </div>
    <div v-if="general.length" class="flex flex-col gap-1">
      <InlineMessage v-for="line in general" :key="line" tone="error">{{ line }}</InlineMessage>
    </div>
    <div class="flex flex-wrap justify-end gap-3 folded:[&>*]:flex-1">
      <Button data-testid="start-cancel" @click="start.close">Cancel</Button>
      <Button
        variant="primary"
        :busy="starting"
        :disabled="store.offline"
        data-testid="start-confirm"
        @click="start.start"
        >Start programme</Button
      >
    </div>
  </div>
</template>
