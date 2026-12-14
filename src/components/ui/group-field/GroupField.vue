<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { MAX_GROUP_NAME } from '@/lib/rowOrder'
import { plainFieldClass } from '@/components/ui/text-field'
import { groupOffers, type GroupOption } from '.'

const props = defineProps<{
  /** The item's group as stored; "" for none. */
  value: string
  /** The tracker's groups, in plan order, each with how many items it has. */
  groups: GroupOption[]
  /** A new item before its name goes in: there is nothing to put in a group yet. */
  disabled?: boolean
}>()
const emit = defineEmits<{
  /** The group picked, typed or cleared (""), once it is settled: a pick, Enter or leaving. */
  change: [name: string]
}>()

const id = useId()
const listId = `${id}-groups`
const hintId = `${id}-hint`
const typed = ref(props.value)
const open = ref(false)
const hi = ref(0)
/** A pointer put focus in it: no ring, as on the page's other plain fields (K262). */
const byPointer = ref(false)
const input = ref<HTMLInputElement | null>(null)

// The stored group changes only once the field settles, so it never cuts across typing.
watch(
  () => props.value,
  (v) => (typed.value = v),
)

const offers = computed(() => groupOffers(props.groups, typed.value))
const shown = computed(() => open.value && offers.value.length > 0)
const optionId = (i: number) => `${id}-option-${i}`

function settle(name: string): void {
  open.value = false
  const next = name.trim()
  // The group it is in already, whatever the case: nothing to save.
  if (next.toLowerCase() === props.value.toLowerCase()) typed.value = props.value
  else emit('change', next)
}

function pick(i: number): void {
  const offer = offers.value[i]
  if (offer) settle(offer.name)
}

function onInput(): void {
  open.value = true
  hi.value = 0
}

function onKeydown(ev: KeyboardEvent): void {
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault()
    if (!shown.value) {
      open.value = true
      hi.value = 0
      return
    }
    const n = offers.value.length
    hi.value = (hi.value + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n
    nextTick(() =>
      document.getElementById(optionId(hi.value))?.scrollIntoView({ block: 'nearest' }),
    )
  } else if (ev.key === 'Enter') {
    ev.preventDefault()
    if (shown.value) pick(hi.value)
    else settle(typed.value)
  } else if (ev.key === 'Escape') {
    // The menu shuts first; a second Escape puts the stored group back.
    ev.preventDefault()
    ev.stopPropagation()
    if (shown.value) open.value = false
    else typed.value = props.value
  }
}

function onBlur(): void {
  byPointer.value = false
  settle(typed.value)
}
</script>

<!--
  The activity page's Group field (GroupField card, K280): plain words under its label like the
  page's other fields (K262), "Add to a group" while empty. Typing offers the tracker's groups whose
  names hold the words, each with its size, and "New group “Archer”" when no group is called that.
  A pick, Enter or leaving the field saves it; an empty field takes the item out of its group. The
  ARIA combobox pattern: the list is the input's, and the arrows move through it while the focus
  stays in the field.
-->
<template>
  <div data-slot="group-field" class="relative flex max-w-[520px] flex-col gap-1">
    <label :for="id" class="label text-ink">Group</label>
    <input
      :id="id"
      ref="input"
      v-model="typed"
      type="text"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      placeholder="Add to a group"
      :maxlength="MAX_GROUP_NAME"
      :disabled="disabled"
      aria-autocomplete="list"
      :aria-expanded="shown"
      :aria-controls="listId"
      :aria-activedescendant="shown ? optionId(hi) : undefined"
      :aria-describedby="hintId"
      :class="plainFieldClass"
      :data-pointer="byPointer ? '' : undefined"
      data-plain
      data-slot="group-field-input"
      data-testid="item-group-field"
      @input="onInput"
      @focus="open = true"
      @pointerdown="byPointer = true"
      @keydown="onKeydown"
      @blur="onBlur"
    />
    <ul
      v-show="shown"
      :id="listId"
      role="listbox"
      aria-label="Groups"
      class="absolute top-full left-[-8px] z-50 mt-1 w-[min(360px,calc(100vw-2*var(--screen-pad-x)))] rounded-lg border border-line bg-panel p-1.5 text-ink shadow-overlay print:hidden"
      data-testid="item-group-menu"
    >
      <li
        v-for="(offer, i) in offers"
        :id="optionId(i)"
        :key="`${offer.size === null ? 'new' : 'old'}:${offer.name}`"
        role="option"
        :aria-selected="i === hi"
        class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-sm px-3 text-base leading-snug hover:bg-tile aria-selected:bg-tile"
        data-testid="item-group-option"
        @pointerdown.prevent="pick(i)"
      >
        <span class="min-w-0 break-words">{{
          offer.size === null ? `New group “${offer.name}”` : offer.name
        }}</span>
        <span v-if="offer.size !== null" class="flex-none text-[16px] text-ink-secondary">{{
          offer.size === 1 ? '1 activity' : `${offer.size} activities`
        }}</span>
      </li>
    </ul>
    <p :id="hintId" class="caption text-ink-secondary">
      Activities with the same group fold together under its name in the week.
    </p>
  </div>
</template>
