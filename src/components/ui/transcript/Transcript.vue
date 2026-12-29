<!-- eslint-disable vue/multi-word-component-names -- the design system's name; it lives in components/ui/ -->
<script setup lang="ts">
import { useId } from 'vue'
import { RotateCcw } from '@lucide/vue'
import { answer } from '@/lib/markdown'
import { AnswerProgress } from '@/components/ui/answer-progress'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import { withCaret, type TranscriptTurn, type TranscriptView } from '.'

const props = withDefaults(
  defineProps<{
    turns: readonly TranscriptTurn[]
    /** AnswerProgress's words while an answer has none yet. */
    progressLabel?: string
    /** The log's accessible name. */
    label?: string
    /** Rows (layout A, the default) or a conversation (K84). */
    view?: TranscriptView
  }>(),
  { progressLabel: undefined, label: 'Conversation', view: 'document' },
)

const emit = defineEmits<{
  /** Try again on a failed turn, by its index in `turns`. */
  retry: [index: number]
}>()

const base = useId()

function html(turn: TranscriptTurn): string {
  const rendered = answer(turn.answer)
  return turn.state === 'streaming' ? withCaret(rendered) : rendered
}

function waiting(turn: TranscriptTurn): boolean {
  return turn.state === 'streaming' && turn.answer === ''
}

/**
 * A turn, its question and the question's text, by view (Transcript card). Document: a row, the
 * question in a 240u left column (180u on Ask, `--ask-q-col`), the answer to its right, a hairline
 * opening each row. Conversation: one column, the question in a `tile` at the right, the answer
 * under it, no hairlines.
 */
const TURN = {
  document:
    'grid grid-cols-[var(--ask-q-col,calc(var(--u)*240))_minmax(0,1fr)] items-start gap-x-[calc(var(--u)*24)] border-t border-line py-[calc(var(--u)*28)] folded:grid-cols-[minmax(0,1fr)] folded:gap-y-2.5 folded:py-5',
  conversation: 'grid gap-[calc(var(--u)*14)] py-[calc(var(--u)*21)] folded:gap-2.5 folded:py-4',
} as const
const QUESTION = {
  document:
    'label pt-[calc(var(--u)*2)] text-(length:--set-label) leading-[1.4] wrap-anywhere text-ink',
  conversation:
    'body justify-self-end max-w-[85%] rounded-lg bg-tile px-[calc(var(--u)*16)] py-[calc(var(--u)*12)] text-(length:--set-text) leading-[1.45] wrap-anywhere text-ink folded:max-w-[92%]',
} as const

/** The answer's text from the Transcript card: the page's body size at a reading measure, or the page's own (`--answer-measure`: Ask's 95 characters, K401). */
const ANSWER = [
  'min-w-0 text-(length:--set-text) leading-[1.55] wrap-break-word text-ink',
  '[&>*]:mb-[0.6em] [&>:last-child]:mb-0 [&_p]:max-w-[var(--answer-measure,68ch)]',
  '[&_ol]:max-w-[var(--answer-measure,64ch)] [&_ol]:list-decimal [&_ol]:pl-[1.2em] [&_ul]:max-w-[var(--answer-measure,64ch)] [&_ul]:list-disc [&_ul]:pl-[1.2em] [&_li]:my-[0.2em]',
  '[&_strong]:font-semibold',
  '[&_a]:rounded-[2px] [&_a]:underline [&_a]:decoration-1 [&_a]:underline-offset-3 [&_a:hover]:decoration-2',
  '[&_code]:rounded-sm [&_code]:bg-tile [&_code]:px-[0.25em] [&_code]:text-[0.9em]',
  '[&_pre]:rounded-sm [&_pre]:bg-tile [&_pre]:p-3 [&_pre]:whitespace-pre-wrap [&_pre_code]:px-0',
  '[&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-[0.75em]',
].join(' ')
</script>

<!--
  The conversation on the Ask page (brand/design-system/project/components/Transcript), in one of
  two views (K84). Document (layout A): a row per turn, the question in the left column and the
  answer at a reading measure to its right, a hairline opening each row; folded, the question sits
  over its answer. Conversation: one column, each question in a tile at the right and its answer
  under it. One polite log; a streaming answer is aria-busy, so a screen reader reads it whole
  rather than piece by piece.
-->
<template>
  <div
    data-slot="transcript"
    :data-view="props.view"
    role="log"
    aria-live="polite"
    :aria-label="label"
  >
    <article
      v-for="(turn, i) in props.turns"
      :key="turn.id ?? i"
      data-slot="transcript-turn"
      :data-state="turn.state"
      :aria-labelledby="`${base}-q${i}`"
      :class="TURN[props.view]"
    >
      <p :id="`${base}-q${i}`" data-slot="transcript-question" :class="QUESTION[props.view]">
        {{ turn.question }}
      </p>
      <div class="min-w-0">
        <p
          v-if="turn.read"
          data-slot="transcript-read"
          class="caption mb-[calc(var(--u)*10)] text-(length:--set-caption) leading-[1.4] text-ink-secondary"
        >
          {{ turn.read }}
        </p>
        <AnswerProgress v-if="waiting(turn)" :label="progressLabel" />
        <!-- eslint-disable vue/no-v-html -- markdown-it with raw HTML off (lib/markdown) -->
        <div
          v-else-if="turn.answer !== ''"
          data-slot="transcript-answer"
          :aria-busy="turn.state === 'streaming' ? 'true' : undefined"
          :class="ANSWER"
          v-html="html(turn)"
        ></div>
        <!-- eslint-enable vue/no-v-html -->
        <InlineMessage
          v-if="turn.message && (turn.state === 'stopped' || turn.state === 'error')"
          :tone="turn.state === 'error' ? 'error' : 'info'"
          :class="turn.answer === '' ? undefined : 'mt-[0.6em]'"
        >
          {{ turn.message }}
        </InlineMessage>
        <Button v-if="turn.state === 'error'" class="mt-3" @click="emit('retry', i)">
          <RotateCcw :stroke-width="1.5" />Try again
        </Button>
      </div>
    </article>
  </div>
</template>
