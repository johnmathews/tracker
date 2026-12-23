<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { MAX_GROUP_NAME } from '@/lib/rowOrder'
import { plainFieldClass } from '@/components/ui/text-field'
import { useLabelColumn } from '@/lib/labelColumn'
import { groupOffers, type GroupOption } from '.'

const props = defineProps<{
  /** The item's group as stored; "" for none. */
  value: string
  /** The tracker's groups, in plan order, each with how many items it has. */
  groups: GroupOption[]
  /** A new item before its name goes in: there is nothing to put in a group yet. */
  disabled?: boolean
  /**
   * Where it stands, with no "Group" label (its name for a screen reader is still "Group"):
   * `name`, right after the activity's name (K407), the group in brackets in the name's serif,
   * or "Add to a group", and a press or focus makes it the field in place; `section`, the plain
   * field in the Group section (K408). Left out, under or beside its label (K280, K321).
   */
  place?: 'name' | 'section'
}>()
const emit = defineEmits<{
  /** The group picked, typed or cleared (""), once it is settled: a pick, Enter or leaving. */
  change: [name: string]
}>()

const id = useId()
/** In a label column (the activity's page, K321): "Group" at the left, the field beside it. */
const beside = useLabelColumn()
const listId = `${id}-groups`
const typed = ref(props.value)
const open = ref(false)
const hi = ref(0)
/** A pointer put focus in it: no ring, as on the page's other plain fields (K262). */
const byPointer = ref(false)
const input = ref<HTMLInputElement | null>(null)
/** After the name (K407): the field is being edited, so it shows as the field, not the words. */
const editing = ref(false)
/** The name last sent and not yet back as `value`: a blur right after a pick sends nothing more. */
let sent: string | null = null

// The stored group changes only once the field settles, so it never cuts across typing.
watch(
  () => props.value,
  (v) => {
    typed.value = v
    sent = null
  },
)

const offers = computed(() => groupOffers(props.groups, typed.value))
const shown = computed(() => open.value && offers.value.length > 0)
const optionId = (i: number) => `${id}-option-${i}`

function settle(name: string): void {
  open.value = false
  const next = name.trim()
  // The group it is in already, whatever the case: nothing to save.
  if (next.toLowerCase() === props.value.toLowerCase()) typed.value = props.value
  else if (next !== sent) {
    typed.value = sent = next
    emit('change', next)
  }
  // After the name (K407), a saved pick or Enter leaves the field: the words show again.
  if (props.place === 'name') input.value?.blur()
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
    else {
      typed.value = props.value
      // After the name (K407), the stored group back and out of the field, as the name's Escape.
      if (props.place === 'name') input.value?.blur()
    }
  }
}

function onFocus(): void {
  open.value = true
  if (props.place !== 'name') return
  editing.value = true
  // The field takes the words' place: the cursor after the words, wherever the press was.
  void nextTick(() => {
    const el = input.value
    if (el && document.activeElement === el) el.setSelectionRange(el.value.length, el.value.length)
  })
}

function onBlur(): void {
  byPointer.value = false
  editing.value = false
  settle(typed.value)
}
</script>

<!--
  The activity page's Group field (GroupField card, K280): plain words under its label like the
  page's other fields (K262), "Add to a group" while empty, at the page's text size. In the label
  column (K321) "Group" sits at the left. With no label (its name for a screen reader is still
  "Group"): after the activity's name (`place="name"`, K407) the group shows in brackets in the
  name's serif at its size, in ink-secondary, or "Add to a group" in the sans at the text size,
  and the field lies over the words, so a press or focus makes it the field in place, the words in
  the sans and in ink; in the Group section (`place="section"`, K408) it is the plain field. Typing
  offers the tracker's groups whose names hold the words, each with its size, and "New group
  “Archer”" when no group is called that. A pick, Enter or leaving the field saves it; an empty
  field takes the item out of its group. The ARIA combobox pattern: the list is the input's, and
  the arrows move through it while the focus stays in the field.
-->
<template>
  <div
    data-slot="group-field"
    :data-beside="beside && !place ? '' : undefined"
    :data-place="place"
    :data-editing="editing ? '' : undefined"
    :class="
      place === 'name'
        ? 'inline-flex max-w-full min-w-0 items-baseline'
        : place === 'section'
          ? 'flex max-w-[520px] min-w-0 flex-col'
          : beside
            ? 'grid grid-cols-[var(--label-col)_minmax(0,1fr)] items-center gap-x-(--label-gap)'
            : 'flex max-w-[520px] flex-col gap-1'
    "
  >
    <label v-if="!place" :for="id" class="label text-ink">Group</label>
    <div class="relative min-w-0" :class="place === 'name' && !disabled && 'group/gf'">
      <!-- After the name, at rest: the group in brackets, or "Add to a group"; the field lies over
           it, so a press on the words is a press in the field. Disabled, the field shows itself,
           its placeholder the words, as a disabled field is not held to text contrast. -->
      <span
        v-if="place === 'name' && !editing && !disabled"
        aria-hidden="true"
        class="block text-ink-secondary group-hover/gf:text-ink"
        :class="[
          value
            ? 'font-serif text-(length:--fs-title) leading-[1.15] font-normal break-words'
            : 'font-sans text-(length:--set-text) leading-normal',
        ]"
        data-slot="group-field-words"
        data-testid="item-group-words"
        >{{ value ? `(${value})` : 'Add to a group' }}</span
      >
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
        :aria-label="place ? 'Group' : undefined"
        aria-autocomplete="list"
        :aria-expanded="shown"
        :aria-controls="listId"
        :aria-activedescendant="shown ? optionId(hi) : undefined"
        :class="[
          plainFieldClass,
          place === 'name' &&
            (editing || disabled
              ? 'block w-[max(220px,calc(var(--u)*220))] max-w-full'
              : 'absolute inset-0 h-full cursor-pointer opacity-0'),
        ]"
        :data-pointer="byPointer ? '' : undefined"
        data-plain
        data-slot="group-field-input"
        data-testid="item-group-field"
        @input="onInput"
        @focus="onFocus"
        @pointerdown="byPointer = true"
        @keydown="onKeydown"
        @blur="onBlur"
      />
      <!-- Under the words, its options' text level with them. -->
      <ul
        v-show="shown"
        :id="listId"
        role="listbox"
        aria-label="Groups"
        class="absolute top-full left-[-8px] z-50 mt-1 rounded-lg border border-line bg-panel p-1.5 text-ink shadow-overlay print:hidden"
        :class="
          beside || place
            ? 'w-[min(360px,max(280px,calc(100%+16px)))]'
            : 'w-[min(360px,calc(100vw-2*var(--screen-pad-x)))]'
        "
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
    </div>
  </div>
</template>
