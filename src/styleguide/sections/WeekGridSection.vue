<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { Day } from '@/stores/planner'
import { DAY_NAMES, addDays, dateKey, dayName, fullDate, isoWeek, mondayOf } from '@/lib/dates'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { Button } from '@/components/ui/button'
import { EXERCISE_CYCLE, cycleDay, type Tracked } from '@/lib/tracker'
import type { Log, Mark } from '@/lib/storage'
import { RECOMMENDED_COLOURS } from '@/lib/accountSettings'
import TrackerGrid from '@/components/TrackerGrid.vue'
import type { PausedLine } from '@/components/TrackerRow.vue'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The card's week (components/WeekGrid/preview.html): Monday 19 October, today Thursday.
const MONDAY = new Date(2026, 9, 19)
const TODAY = 3
const WEEK = 'sg'

const days: Day[] = DAY_NAMES.map((name, i) => {
  const d = addDays(MONDAY, i)
  return {
    name,
    date: String(d.getDate()),
    full: fullDate(d),
    key: dateKey(d),
    week: dateKey(MONDAY),
    index: i,
    shade: false,
    isToday: i === TODAY,
    isFuture: i > TODAY,
  }
})

type Row = Tracked & { chips: string[] }
const rows = reactive<Row[]>([
  { id: 'pu', name: 'Push-ups', target: 4, chips: ['3 × 12'] },
  { id: 'pl', name: 'Pull-ups', target: 3, chips: ['3 × 5'] },
  { id: 'sq', name: 'Squats', target: 3, chips: ['3 × 15', '16 kg'] },
  { id: 'kh', name: 'Kettlebell halos', target: 2, chips: ['8 each side'] },
])
// Great, partial, missed and empty, in all three drawings, so every kind of mark shows.
const _ = null
const log = reactive<Log>({
  [WEEK]: {
    pu: ['great', _, 'partial-solid', 'great-hatch', _, _, _],
    pl: ['great-solid', _, _, 'missed', _, _, _],
    sq: [_, 'great-hatch', 'great', 'partial-hatch', _, _, _],
    kh: [_, 'missed-solid', _, 'great-solid', _, _, _],
  },
})
const week = computed(() => log[WEEK]!)

/**
 * Two lines a row (K340): Push-ups and Kettlebell halos show their notes on a second line, cut to
 * one, and the other rows keep that line blank, so every row is one height. Kettlebell halos' long
 * name is cut beside its chips.
 */
const NOTES: Record<string, string> = {
  pu: 'Slow on the way down, and a pause at the bottom of each one.',
  kh: '**Ribs down.** Change direction each set.',
}
/**
 * A note hidden from the week (K335): Squats' note takes no line, and the NoteMark after its chips
 * opens it. With no other note on show, every row keeps one line.
 */
const HIDDEN_NOTES: Record<string, string> = {
  sq: 'Knees out over the toes. **Heels down.**',
}
const longRows = computed(() =>
  rows.map((r) => (r.id === 'kh' ? { ...r, name: 'Kettlebell halos, standing, both hands' } : r)),
)

/*
 * Rest days (WeekGrid card, K218): Thursday, today, rests with its marks meeting the pick, so it
 * shows as rest and not as met; Saturday is planned as one. A press on a day's name marks it or
 * unmarks it; nothing is saved. Each example sets its own look and colour (main.css).
 */
const PICK = 3
const rest = reactive<boolean[]>([false, false, false, true, false, true, false])
const met = computed(() =>
  days.map((_, i) => rows.filter((r) => week.value[r.id]?.[i]).length >= PICK),
)
/** One row in each other colour, Band, with Wednesday a rest day and a set done. */
const OTHER_COLOURS = ['blue', 'violet', 'sand'] as const
const oneRow = [rows[0]!]
const otherRest = days.map((_, i) => i === 2)

/*
 * Today's highlight (Settings › Labs, K363): Thursday's name, today's, filled with the chosen
 * colour, its words in the colour's own ink, and no line anywhere; the fill even round the name
 * and rounded at every corner (K364); Saturday rests in Band, and in
 * one example Thursday rests too, its band under the fill. Each example sets its own colour, as
 * App sets the root's (main.css). With None nothing marks today (K36): the examples above.
 */
const satRest = days.map((_, i) => i === 5)
const todayRest = days.map((_, i) => i === TODAY || i === 5)
/** Planned days in each colour (K416): Monday, which is marked, the day after today and Saturday. */
const RECOMMENDED = RECOMMENDED_COLOURS.filter((c) => c !== 'none')
const recommendedFor = () => days.map((_, i) => i === 0 || i === 4 || i === 5)
const OTHER_BORDERS = ['ink', 'violet', 'sand'] as const

/** The grid's keys (WeekGrid card, Accessibility; src/composables/gridNav.ts). */
const KEYS: [string, string][] = [
  ['Tab', 'Lands once on the grid: today’s first mark, or the last cell used. Tab again leaves.'],
  ['Arrows', 'Move cell by cell: day names, row names and days. Never wrap.'],
  ['Up from the first row', 'The day names, Monday’s from a row name (K223).'],
  ['Home, End', 'First and last cell in the row.'],
  ['Ctrl+Home, Ctrl+End', 'First and last cell of the grid: Monday’s name first.'],
  ['Space, Enter', 'Step a day’s mark: great, partial, missed in each drawing, then empty.'],
  ['Space, Enter on a day’s name', 'Mark the day as a rest day, or unmark it (K218).'],
  ['Backspace', 'Step a day’s mark back, or take one set off (K201).'],
  ['Delete', 'Empty a day (K201).'],
  ['Enter on a name', 'Opens the item’s own page, in one press.'],
  ['F2, Escape', 'Into a cell’s other controls: a note’s button. Escape back.'],
]

function marksFor(id: string): (Mark | null)[] {
  return week.value[id] ?? []
}

/*
 * A programme tracker's week (PlannerScreen card, programmes spec §9.5): Back squat is paused until
 * Mon 28 Dec for its knee, so its row says so in place of its boxes. "Paused until Mon 28 Dec." is
 * paused-ink at 600; the reason and the icon stay ink-secondary (K169). Monday and Tuesday are
 * locked: marks stay open for today and yesterday.
 */
const PROGRAMME_WEEK = 'sg-programme'
const programmeRows: Row[] = [
  { id: 'bs', name: 'Back squat', target: 3, chips: ['5 × 5'] },
  { id: 'bp', name: 'Bench press', target: 3, chips: ['5 × 5', '40 kg'] },
]
const programmeLog = reactive<Log>({
  [PROGRAMME_WEEK]: { bs: [_, _, _, _, _, _, _], bp: ['great', _, 'great', _, _, _, _] },
})
const programmeLocked = days.map((_, i) => i < TODAY - 1)
/** Wednesday, yesterday and still open, is a rest day: the band runs through the paused row. */
const programmeRest = days.map((_, i) => i === TODAY - 1)
function pausedFor(item: Tracked): PausedLine | null {
  return item.id === 'bs' ? { lead: 'Paused until Mon 28 Dec.', reason: 'Knee.' } : null
}

/*
 * Last 7 days (K243) ending on Wednesday 21 October: Thursday to Sunday fall in week 42, even, so
 * they are shaded (K248); Sunday rests, its band over the shade. The arrows move it 7 days and the
 * days slide (K249), or fade in under reduced motion (K250).
 */
const windowWeeks = ref(0)
const windowShift = ref({ by: 0, n: 0 })
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const windowDays = computed<Day[]>(() =>
  Array.from({ length: 7 }, (_, i) => {
    const d = addDays(new Date(2026, 9, 15), 7 * windowWeeks.value + i)
    return {
      name: dayName(d),
      date: String(d.getDate()),
      full: fullDate(d),
      key: dateKey(d),
      week: dateKey(mondayOf(d)),
      index: (d.getDay() + 6) % 7,
      shade: isoWeek(mondayOf(d)).week % 2 === 0,
      isToday: windowWeeks.value === 0 && i === 6,
      isFuture: windowWeeks.value > 0,
    }
  }),
)
const windowRest = computed(() => windowDays.value.map((d) => d.index === 6))
function moveWindow(weeks: number): void {
  windowWeeks.value += weeks
  windowShift.value = { by: 7 * weeks, n: windowShift.value.n + 1 }
}

/**
 * A phone's strip of days (K252): four weeks from Monday 28 September to today, Wednesday 21
 * October, a week's worth on show. Folded it scrolls sideways a day at a time; the line above it
 * says the last day on show, as the page heading would. The arrows scroll it 7 days, and Today goes
 * back to its end. Earlier weeks don't load here.
 */
const stripDays = computed<Day[]>(() =>
  Array.from({ length: 24 }, (_, i) => {
    const d = addDays(new Date(2026, 8, 28), i)
    return {
      name: dayName(d),
      date: String(d.getDate()),
      full: fullDate(d),
      key: dateKey(d),
      week: dateKey(mondayOf(d)),
      index: (d.getDay() + 6) % 7,
      shade: isoWeek(mondayOf(d)).week % 2 === 0,
      isToday: i === 23,
      isFuture: false,
    }
  }),
)
const stripRest = computed(() => stripDays.value.map((d) => d.index === 6))
const strip = reactive({
  shown: 7,
  last: null as string | null,
  move: { by: 0 as number | null, n: 0 },
})
const stripLive = ref<string | null>(null)
const stripLine = computed(() => {
  const key = stripLive.value
  return key === null ? 'Last day on show: today' : `Last day on show: ${key}`
})
function stripAsk(by: number | null): void {
  strip.move = { by, n: strip.move.n + 1 }
}
</script>

<!-- The card's grid, drawn by the app's own TrackerGrid. Edit plan has the same columns (K120), so
     there is no toggle. A press steps a mark, and a press on a day's name marks a rest day;
     nothing is saved. -->
<template>
  <ExampleGroup>
    <StateExample state="On screen. Today is Thursday." class="w-full">
      <div id="sg-week-grid-screen" class="w-full">
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, week of 19 October"
          :items="rows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          @toggle="(id, day) => cycleDay(log, WEEK, id, day, EXERCISE_CYCLE)"
        />
      </div>
    </StateExample>
    <StateExample
      state="Two lines a row (K340): Push-ups and Kettlebell halos show a note, cut to one line; the other rows keep the line blank, so every row is one height. A name too long for its line is cut beside its chips. The boxes are the row less 8px (K341)."
      class="w-full"
    >
      <div id="sg-week-grid-two-lines" class="w-full">
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises with notes, week of 19 October"
          :items="longRows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :note-for="(item) => NOTES[item.id] ?? ''"
          @toggle="(id, day) => cycleDay(log, WEEK, id, day, EXERCISE_CYCLE)"
        />
      </div>
    </StateExample>
    <StateExample
      state="A note hidden from the week (K335): Squats' note takes no line, and the NoteMark after its chips opens it, with “Hidden in the week. Show it again on its page.” No other note shows, so every row keeps one line."
      class="w-full"
    >
      <div id="sg-week-grid-hidden-note" class="w-full">
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises with a hidden note, week of 19 October"
          :items="rows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :note-for="() => ''"
          :hidden-note-for="(item) => HIDDEN_NOTES[item.id] ?? ''"
          @toggle="(id, day) => cycleDay(log, WEEK, id, day, EXERCISE_CYCLE)"
        />
      </div>
    </StateExample>
    <StateExample
      state="An empty tracker (K338): no rows, so one quiet row under the day names holds “+ Add exercise” in ink-secondary, a 44px target that goes to ink on a tile under the pointer. A food tracker says “Add food”."
      class="w-full"
    >
      <div id="sg-week-grid-empty" class="w-full">
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="An empty tracker, week of 19 October"
          :items="[]"
          :days="days"
          :marks-for="() => []"
          :add="{ text: 'Add exercise', label: 'Add exercise to Upper body' }"
        />
      </div>
    </StateExample>
    <StateExample
      state="A programme tracker. Back squat is paused: “Paused until Mon 28 Dec.” leads in paused-ink at 600, and “Knee.” and the icon stay ink-secondary (K169). Monday and Tuesday are locked: their names don’t mark a rest day. Wednesday is a rest day, its band carried across the paused row (K224)."
      class="w-full"
    >
      <div id="sg-week-grid-programme-paused" class="w-full">
        <TrackerGrid
          section="exercise"
          label="Strength 5×5"
          table-label="Strength 5×5, week of 19 October"
          :items="programmeRows"
          :days="days"
          :marks-for="(id) => programmeLog[PROGRAMME_WEEK]![id] ?? []"
          :details-for="(item) => (item as Row).chips"
          :locked-days="programmeLocked"
          :paused-for="pausedFor"
          :rest-days="programmeRest"
          @toggle="(id, day) => cycleDay(programmeLog, PROGRAMME_WEEK, id, day, EXERCISE_CYCLE)"
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="Rest days">
    <StateExample
      state="Band, Green, the default. Thursday, today, is a rest day whose marks meet the pick: it shows as rest, with no pen and no underline. Saturday is planned as one. Press a day’s name to mark it or unmark it."
      class="w-full"
    >
      <div
        id="sg-week-grid-rest-band"
        class="w-full"
        data-rest-look="band"
        data-rest-colour="green"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, week of 19 October, Band"
          :items="rows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :met-days="met"
          :rest-days="rest"
          @toggle="(id, day) => cycleDay(log, WEEK, id, day, EXERCISE_CYCLE)"
          @toggle-rest="(day) => (rest[day] = !rest[day])"
        />
      </div>
    </StateExample>
    <StateExample
      state="Name only: the name and “rest” in the rest ink, and no band. The same week."
      class="w-full"
    >
      <div
        id="sg-week-grid-rest-name"
        class="w-full"
        data-rest-look="name"
        data-rest-colour="green"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, week of 19 October, Name only"
          :items="rows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :met-days="met"
          :rest-days="rest"
          @toggle="(id, day) => cycleDay(log, WEEK, id, day, EXERCISE_CYCLE)"
          @toggle-rest="(day) => (rest[day] = !rest[day])"
        />
      </div>
    </StateExample>
    <StateExample
      v-for="colour in OTHER_COLOURS"
      :key="colour"
      :state="`Band in ${colour[0]!.toUpperCase()}${colour.slice(1)}: Wednesday rested, with a set done.`"
      class="w-full"
    >
      <div
        :id="`sg-week-grid-rest-${colour}`"
        class="w-full"
        data-rest-look="band"
        :data-rest-colour="colour"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          :table-label="`Exercises, week of 19 October, Band in ${colour}`"
          :items="oneRow"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="otherRest"
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="Today’s highlight (Labs)">
    <StateExample
      state="Orange, the first colour: Thursday’s name, today’s, filled down to the day names’ rule, rounded at the top, its words in the colour’s own ink. No line round the column or a box. Saturday rests in Band. Folded, the name’s button is filled."
      class="w-full"
    >
      <div
        id="sg-week-grid-today-orange"
        class="w-full"
        data-rest-look="band"
        data-rest-colour="green"
        data-today-border="orange"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, week of 19 October, today’s highlight in orange"
          :items="rows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="satRest"
        />
      </div>
    </StateExample>
    <StateExample
      state="Pale red, Thursday resting too: the fill over its rest band, which runs on down the column under it."
      class="w-full"
    >
      <div
        id="sg-week-grid-today-rest"
        class="w-full"
        data-rest-look="band"
        data-rest-colour="green"
        data-today-border="pale-red"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, week of 19 October, today’s highlight in pale red, resting"
          :items="rows"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="todayRest"
        />
      </div>
    </StateExample>
    <StateExample
      v-for="colour in OTHER_BORDERS"
      :key="colour"
      :state="`${colour[0]!.toUpperCase()}${colour.slice(1)}.`"
      class="w-full"
    >
      <div
        :id="`sg-week-grid-today-${colour}`"
        class="w-full"
        data-rest-look="band"
        data-rest-colour="green"
        :data-today-border="colour"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          :table-label="`Exercises, week of 19 October, today’s highlight in ${colour}`"
          :items="oneRow"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="satRest"
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="Recommended days (Labs)">
    <StateExample
      v-for="colour in RECOMMENDED"
      :key="colour"
      :state="`${colour[0]!.toUpperCase()}${colour.slice(1).replace('-', ' ')}: Monday, Friday and Saturday are planned, their boxes’ borders in the colour, marked or not (K415). Saturday rests in Band, to show the colour on it; in the week a rest day has none.`"
      class="w-full"
    >
      <div
        :id="`sg-week-grid-recommended-${colour}`"
        class="w-full"
        data-rest-look="band"
        data-rest-colour="green"
        :data-recommended-colour="colour"
      >
        <TrackerGrid
          section="exercise"
          label="Exercise"
          :table-label="`Exercises, week of 19 October, recommended days in ${colour}`"
          :items="oneRow"
          :days="days"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="satRest"
          :recommended-for="recommendedFor"
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="Last 7 days: an even week’s shade and the sliding days">
    <StateExample
      state="Thursday to Sunday are week 42’s, an even week, shaded tile; Sunday rests, its band over the shade (K248). The arrows move the window 7 days and the days slide while the names stay still (K249); under reduced motion the new days fade in (K250)."
      class="w-full"
    >
      <div id="sg-week-grid-window" class="flex w-full flex-col gap-4">
        <div class="flex gap-2">
          <Button data-testid="sg-window-back" @click="moveWindow(-1)">7 days back</Button>
          <Button data-testid="sg-window-on" @click="moveWindow(1)">7 days on</Button>
        </div>
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, last 7 days"
          :items="rows"
          :days="windowDays"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="windowRest"
          :shift="windowShift"
          :reduced="reducedMotion"
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="A phone’s strip of days">
    <StateExample
      state="On a phone, folded, the days are one strip that scrolls sideways and snaps to a day, a week’s worth on show, ending at today (K252). Each week’s days keep their shade. The arrows scroll 7 days; Today goes back to the end. Wider, every day shows."
      class="w-full"
    >
      <div id="sg-week-grid-strip" class="flex w-full flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2">
          <Button data-testid="sg-strip-back" @click="stripAsk(-7)">7 days back</Button>
          <Button data-testid="sg-strip-on" @click="stripAsk(7)">7 days on</Button>
          <Button data-testid="sg-strip-today" @click="stripAsk(null)">Today</Button>
          <span class="text-base text-ink" data-testid="sg-strip-line">{{ stripLine }}</span>
        </div>
        <TrackerGrid
          section="exercise"
          label="Exercise"
          table-label="Exercises, the last four weeks"
          :items="rows"
          :days="stripDays"
          :marks-for="marksFor"
          :details-for="(item) => (item as Row).chips"
          :rest-days="stripRest"
          :strip="strip"
          :reduced="reducedMotion"
          @strip-live="(key) => (stripLive = key)"
          @strip-rest="(key) => ((stripLive = key), (strip.last = key))"
        />
      </div>
    </StateExample>
  </ExampleGroup>
  <ExampleGroup title="Keyboard">
    <dl
      class="grid w-full max-w-160 grid-cols-[auto_1fr] gap-x-6 gap-y-2"
      data-testid="sg-week-grid-keys"
    >
      <template v-for="[key, does] in KEYS" :key="key">
        <dt class="text-base font-semibold text-ink">{{ key }}</dt>
        <dd class="text-base text-ink">{{ does }}</dd>
      </template>
    </dl>
  </ExampleGroup>
</template>
