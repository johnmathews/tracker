<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { Upload } from '@lucide/vue'
import { NEW_PROGRAMME_HREF } from '@/lib/routes'
import { problemsLine } from '@/lib/programmes'
import { useProgrammesStore } from '@/stores/programmes'
import { Button, buttonVariants } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import type { useProgrammeAdd } from '@/composables/programmeAdd'
import { HINT, LABEL } from './styles'

const props = defineProps<{ add: ReturnType<typeof useProgrammeAdd> }>()
const store = useProgrammesStore()
const { json, problems, message, checking, hasProblems } = props.add
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const ids = { json: useId(), jsonHint: useId(), errors: useId() }
</script>

<!--
  Programmes › Add (ProgrammesPage card, K147): the way to the builder, then pasted JSON or a file
  for the validator, which lists every problem with its path.
-->
<template>
  <div class="flex max-w-[820px] flex-col gap-5 pt-4" data-testid="programme-add">
    <a
      :href="NEW_PROGRAMME_HREF"
      :class="buttonVariants({ variant: 'primary' })"
      class="self-start folded:w-full"
      data-slot="button"
      data-testid="add-build"
      >Build a programme</a
    >
    <hr class="border-line" />
    <div class="flex flex-col gap-1">
      <label :for="ids.json" :class="LABEL">Programme JSON</label>
      <textarea
        :id="ids.json"
        v-model="json"
        rows="7"
        spellcheck="false"
        class="block w-full min-w-0 resize-y overflow-x-auto rounded-sm border border-control-border bg-panel px-3.5 py-2.5 font-sans text-[max(16px,calc(var(--u)*17))] leading-[1.45] whitespace-pre text-ink hover:not-aria-invalid:border-ink aria-invalid:border-error-ink"
        :aria-invalid="hasProblems ? 'true' : undefined"
        :aria-describedby="hasProblems ? `${ids.jsonHint} ${ids.errors}` : ids.jsonHint"
        data-testid="add-json"
      />
      <p :id="ids.jsonHint" :class="HINT">
        Paste a programme in the tracker-programme/1 format, or choose a file.
      </p>
    </div>
    <div v-if="hasProblems" :id="ids.errors" class="flex flex-col gap-2" data-testid="add-errors">
      <InlineMessage tone="error">{{ message ?? problemsLine(problems.length) }}</InlineMessage>
      <ul
        v-if="problems.length"
        class="flex flex-col gap-1.5 pl-6 text-(length:--set-caption) leading-[1.35] text-ink"
      >
        <li
          v-for="p in problems"
          :key="`${p.path}: ${p.message}`"
          data-testid="add-error"
          :data-path="p.path"
        >
          <span class="font-semibold wrap-anywhere">{{ p.path }}:</span> {{ p.message }}
        </li>
      </ul>
    </div>
    <div class="flex flex-wrap gap-3">
      <Button data-testid="add-choose-file" @click="fileInput?.click()"
        ><Upload :stroke-width="1.5" />Choose file</Button
      >
      <input
        ref="fileInput"
        type="file"
        accept=".json,application/json"
        class="hidden"
        aria-label="Programme file"
        data-testid="add-file"
        @change="add.onFile"
      />
      <Button
        variant="primary"
        :busy="checking"
        :disabled="store.offline"
        data-testid="add-check"
        @click="add.check"
        >Check and add</Button
      >
    </div>
  </div>
</template>
