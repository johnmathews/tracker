<script setup lang="ts">
import { Chip } from '@/components/ui/chip'
import { changedDetails, type ChipText } from '@/lib/trackerTypes'
import type { Exercise } from '@/lib/storage'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

/** Every form the detail takes (Chip card), with its fields. */
const FORMS = [
  { state: 'Sets and reps', text: '3 × 12', id: 'sets-reps' },
  { state: 'Sets and reps, each side', text: '3 × 8 each side', id: 'sets-reps-side' },
  { state: 'Reps only', text: '10 reps a set', id: 'reps' },
  { state: 'Reps only, each side', text: '8 each side', id: 'reps-side' },
  { state: 'Sets only', text: '3 sets', id: 'sets' },
  { state: 'Sets and time', text: '3 × 45 s', id: 'sets-time' },
  { state: 'Time only, each side', text: '1 min 30 s each side', id: 'time-side' },
  { state: 'Weight', text: '16 kg', id: 'weight' },
  { state: 'A count a day', text: '5 cups a day', id: 'per-day' },
  { state: 'A count a day, no unit', text: '5 a day', id: 'per-day-plain' },
]

const PU: Exercise = { id: 'pu', name: 'Push Ups', sets: 2, reps: 12, target: 3 }
const DS: Exercise = { id: 'ds', name: 'Deep Squats', sets: 2, duration: 120, reps: 0, target: 3 }
const SQ: Exercise = { id: 'sq', name: 'Squats', sets: 3, reps: 15, weight: 16, target: 3 }
/** Week rows (K342): the chips on the name's baseline, unfilled; a name too long is cut. */
const WEEK_ROWS: { name: string; chips: string[]; id?: string }[] = [
  { name: 'Club swings', chips: ['3 × 12 each side', '5 kg'], id: 'club-swings' },
  { name: 'Back extensions', chips: ['3 × 2 min'] },
  { name: 'Kettlebell halos with a name far too long for its line', chips: ['3 × 10', '12 kg'] },
]
/** A week changed from Wednesday (K287): each row's chips, as the week view writes them. */
const CHANGED: { name: string; id: string; chips: ChipText[] }[] = [
  { name: 'Push Ups', id: 'reps', chips: changedDetails('strength', PU, { ...PU, reps: 15 }, 2) },
  { name: 'Deep Squats', id: 'sets', chips: changedDetails('mobility', DS, { ...DS, sets: 3 }, 2) },
  { name: 'Squats', id: 'weight', chips: changedDetails('strength', SQ, { ...SQ, weight: 20 }, 2) },
]
</script>

<!-- The card's forms (components/Chip/preview.html), then chips under a name, then a week row's
     chips on the name's baseline without their fill (K342), then a week changed from Wednesday (K287), then the one state a chip names: "Shared", after a
     library programme's name (K171). -->
<template>
  <div class="flex flex-col gap-8">
    <ExampleGroup title="Every form the detail takes">
      <StateExample v-for="f in FORMS" :key="f.id" :state="f.state">
        <Chip :id="`sg-chip-${f.id}`">{{ f.text }}</Chip>
      </StateExample>
    </ExampleGroup>
    <ExampleGroup title="Under a name">
      <ul class="w-full max-w-90 border-t border-line">
        <li class="border-b border-line py-2">
          <span class="body block font-semibold">Squats</span>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Chip>3 × 15</Chip><Chip>16 kg</Chip>
          </span>
        </li>
        <li class="border-b border-line py-2">
          <span class="body block font-semibold">Plank</span>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Chip>3 sets</Chip>
          </span>
        </li>
        <li class="border-b border-line py-2">
          <span class="body block font-semibold">Back extensions</span>
        </li>
      </ul>
    </ExampleGroup>
    <ExampleGroup title="In a week row: on the name’s baseline, no fill, one line (K342)">
      <ul class="w-full max-w-120 border-t border-line">
        <li
          v-for="row in WEEK_ROWS"
          :key="row.name"
          class="flex items-baseline gap-x-[calc(var(--u)*12)] border-b border-line py-2 whitespace-nowrap"
        >
          <span class="min-w-0 truncate text-(length:--name-text) leading-[1.2] font-semibold">{{
            row.name
          }}</span>
          <Chip
            v-for="chip in row.chips"
            :id="row.id ? `sg-chip-week-${row.id}` : undefined"
            :key="chip"
            in-week
            class="flex-none text-(length:--detail-text)"
            >{{ chip }}</Chip
          >
        </li>
      </ul>
    </ExampleGroup>
    <ExampleGroup title="A changed week: from Wednesday (K287)">
      <ul class="w-full max-w-90 border-t border-line">
        <li v-for="row in CHANGED" :key="row.id" class="border-b border-line py-2">
          <span class="body block font-semibold">{{ row.name }}</span>
          <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <template v-for="(chip, i) in row.chips" :key="i">
              <Chip v-if="typeof chip === 'string'">{{ chip }}</Chip>
              <Chip
                v-else
                :id="`sg-chip-changed-${row.id}`"
                :parts="chip.parts"
                :said="chip.said"
              />
            </template>
          </span>
        </li>
      </ul>
    </ExampleGroup>
    <ExampleGroup title="A state, after a name (the admin's Library)">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="body font-semibold">Strength 5×5</span>
        <Chip id="sg-chip-shared">Shared</Chip>
      </div>
    </ExampleGroup>
  </div>
</template>
