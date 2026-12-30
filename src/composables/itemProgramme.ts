import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import {
  activityOptions,
  dayText,
  firstChangeDay,
  numberOf,
  programmeWeekOn,
  sentenceCase,
  weekOf,
  type Change,
  type ChangeRequest,
  type Field,
  type Run,
} from '@/lib/programmes'
import {
  boxValue,
  fieldLabel,
  inMinutes,
  minutesWords,
  riseText,
  risesOf,
  setText,
  styleOf,
  valueOn,
  weeksAhead,
  type Rise,
} from '@/lib/programmeEdit'
import { dayBefore } from '@/lib/runActions'
import { dayRows, fromDayLine } from '@/lib/words'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'

/** One of the page's boxes: a field's own number, or how much it goes up by. */
export type BoxKey = Field | `up-${Field}`

export interface ItemProgrammeOptions {
  /** The programme tracker's id; null for an ordinary tracker, whose plan is its own. */
  tracker: () => string | null
  /** The activity's key, which is its item's id (§8.6). */
  activity: () => string | null
  /** Whether the week on show has it: one that hasn't shows its latest plan, as words. */
  inWeek: () => boolean
  /** Whether the person the page was made for is still signed in (`useSamePerson`). */
  samePerson: () => boolean
}

/** The change just saved, in words, with the number Undo takes back. */
type Saved = { seq: number; lead: string; rest: string }

const STALE = 'The plan changed on another device. Check the number, then save it again.'
/** A day's minutes, the most a cardio session can be. */
const MOST_MINUTES = 1440

function problemText(res: { problems: { message: string }[]; message: string | null }): string {
  return sentenceCase(res.problems[0]?.message ?? res.message ?? 'That couldn’t be saved.')
}

/**
 * A programme activity's plan on its page (ItemPage card, K505, K506): its numbers as they stand on
 * the day changes count from, and saving one as its box is left, as an ordinary activity's are.
 * A number is a Set value change and an increase a Set increase, each asked of the server first
 * (P4), so the log, the lock on past days and Undo all hold. Saves run one after another.
 *
 * In a week whose number isn't the plan's own (a deload, or one set by hand) a Set value would leave
 * the week on show as it was. The number typed is for that week then, so it changes that week only.
 */
export function useItemProgramme({ tracker, activity, inWeek, samePerson }: ItemProgrammeOptions) {
  const store = useProgrammesStore()
  const sync = useSyncStore()
  const planner = usePlannerStore()

  const loadError = ref<string | null>(null)
  // The run's grid is the page's (P4): read it, and again whenever the state lists a newer one or a
  // new day has begun.
  watch(
    () => [tracker(), sync.runs[tracker() ?? '']?.rev, sync.today] as const,
    async ([id]) => {
      if (id === null) return
      const res = await store.ensureRun(id)
      loadError.value = res && !res.ok ? res.message : null
    },
    { immediate: true },
  )

  const run = computed<Run | null>(() => store.byTracker[tracker() ?? ''] ?? null)
  const key = computed(() => activity() ?? '')
  const inRun = computed(() => run.value?.grid.activities.find((a) => a.key === key.value) ?? null)
  /** An end set for a later day: the plan can't change from then on, and why, in words (K168). */
  const ending = computed(() => {
    const r = run.value
    if (!r?.ended || r.status === 'ended') return null
    const cancel = r.canReopen ? ' To change it, cancel the end on the programme’s page.' : ''
    return `The programme ends on ${dayText(dayBefore(r.ended.from))}, so its plan can’t change.${cancel}`
  })
  /** Whether the activity can still change: neither it nor its programme has ended, or will. */
  const live = computed(() => {
    const ended = inRun.value?.endedOn
    return (
      !!inRun.value &&
      !ending.value &&
      run.value!.status !== 'ended' &&
      !(ended && ended <= run.value!.today)
    )
  })
  const paused = computed(
    () =>
      live.value &&
      activityOptions(run.value!, key.value).some((o) => o.kind === 'resume-activity'),
  )

  /* ---- The day a change counts from: today or later, in the week on show. ---- */

  const week = computed(() => (run.value ? weekOf(run.value.grid, planner.weekKey) : null))
  /** The days of the week on show a change can count from (0 for Monday): none in a past week. */
  const days = computed(() =>
    (week.value?.days ?? []).flatMap((d, i) =>
      d.date >= run.value!.today &&
      (d.status === 'paused' || (d.status === 'running' && d.programmeWeek !== null))
        ? [i]
        : [],
    ),
  )
  const picked = ref<number | null>(null)
  watch(
    () => planner.weekKey,
    () => {
      picked.value = null
      saved.value = null
    },
  )
  const fromDay = computed(() =>
    picked.value !== null && days.value.includes(picked.value)
      ? picked.value
      : (days.value[0] ?? null),
  )
  /** Today's place in the week on show, by the server's today; null on another week. */
  const todayIndex = computed(() => {
    const at = week.value?.days.findIndex((d) => d.date === run.value!.today) ?? -1
    return at < 0 ? null : at
  })
  const from = computed(() =>
    fromDay.value === null ? null : week.value!.days[fromDay.value]!.date,
  )
  const fromLine = computed(() =>
    fromDay.value === null ? [] : fromDayLine(planner.monday, fromDay.value, todayIndex.value),
  )
  const fromOptions = computed(() => dayRows(planner.monday, days.value, todayIndex.value))
  function pickDay(day: number): void {
    picked.value = day
    saved.value = null
  }

  /* ---- The numbers on that day. ---- */

  const style = computed(() => styleOf(run.value!, key.value))
  const drafts = reactive<Partial<Record<BoxKey, string>>>({})
  const errors = reactive<Partial<Record<BoxKey, string>>>({})
  const hasErrors = computed(() => Object.values(errors).some(Boolean))

  function on(field: Field): number | undefined {
    return from.value === null ? undefined : valueOn(run.value!.grid, key.value, field, from.value)
  }
  const target = computed(() => on('target'))
  const rises = computed<Rise[]>(() =>
    from.value === null ? [] : risesOf(run.value!, key.value, from.value),
  )
  /**
   * Whether the page has boxes for the numbers. Offline the plan can't change (spec §11.2), so it
   * reads as words, unless a number typed hasn't been saved: that one stays, with what went wrong.
   */
  const editable = computed(
    () =>
      live.value &&
      inWeek() &&
      target.value !== undefined &&
      (!store.offline || Object.keys(drafts).length > 0),
  )
  const has = (field: Field): boolean => on(field) !== undefined
  const fields = computed<Field[]>(() =>
    (['sets', 'reps', 'duration', 'distance', 'target'] as const).filter(has),
  )

  const fieldOf = (box: BoxKey): Field => box.replace('up-', '') as Field
  const riseFor = (box: BoxKey) =>
    box.startsWith('up-') ? rises.value.find((r) => r.field === fieldOf(box)) : undefined
  function stored(box: BoxKey): number {
    const rise = riseFor(box)
    if (!rise) return boxValue(fieldOf(box), on(fieldOf(box)) ?? 0, style.value)
    return rise.how === 'rate' ? rise.by : boxValue(rise.field, rise.by, style.value)
  }
  const text = (box: BoxKey): string => drafts[box] ?? String(stored(box))
  function type(box: BoxKey, value: string): void {
    drafts[box] = value
  }
  function drop(box: BoxKey): void {
    delete drafts[box]
    delete errors[box]
  }

  /* ---- Saving, one change after another. ---- */

  const saved = ref<Saved | null>(null)
  /** The line is gone once its change is: undone from the overview, or on another device. */
  const savedNow = computed(() =>
    saved.value && run.value?.log.some((e) => e.seq === saved.value!.seq && e.undoneBy === null)
      ? saved.value
      : null,
  )
  const undoError = ref<string | null>(null)
  /** The page has closed; what it was saving goes on. */
  let closed = false
  onScopeDispose(() => (closed = true))
  const saving = ref(0)
  let last: Promise<void> = Promise.resolve()
  /** The numbers waiting to be saved: leaving a box and then the page asks for one save, not two. */
  const sending: Partial<Record<BoxKey, string>> = {}
  function queue(work: () => Promise<void>): void {
    saving.value++
    // One that breaks doesn't hold up the ones after it.
    last = last
      .then(work)
      .catch((e: unknown) => console.error(e))
      .finally(() => {
        saving.value--
      })
  }

  /**
   * Previews `request` and confirms it, once more when the plan moved on between the two. `instead`
   * may put another change in its place after seeing the preview's run.
   */
  async function send(
    id: string,
    request: ChangeRequest,
    instead: (grid: Run['grid']) => ChangeRequest | null = () => null,
  ): Promise<{ run: Run; sent: ChangeRequest } | { error: string }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      let sent = request
      let preview = await store.previewChange(id, sent)
      if (!preview.ok) return { error: problemText(preview) }
      const other = instead(preview.data.grid)
      if (other) {
        sent = other
        preview = await store.previewChange(id, sent)
        if (!preview.ok) return { error: problemText(preview) }
      }
      const done = await store.confirmChange(id, sent, preview.data.rev)
      if (done.ok) return { run: done.data, sent }
      if (!('stale' in done)) return { error: problemText(done) }
    }
    return { error: STALE }
  }

  /** A box was left: its number is saved from the day shown, or it says what is wrong. */
  function commit(box: BoxKey): void {
    const typed = drafts[box]
    const id = tracker()
    if (typed === undefined || id === null || !run.value || !samePerson()) return
    // While a save is under way the stored number may be about to change, so its turn decides.
    if (!typed.trim() || (!saving.value && numberOf(typed) === stored(box))) {
      drop(box)
      return
    }
    const day = from.value
    if (day === null) return
    const field = fieldOf(box)
    const rise = riseFor(box)
    const shown = numberOf(typed)
    if (typeof shown !== 'number') {
      errors[box] = 'Enter a number.'
      return
    }
    // The server words a time in seconds; this box is in minutes.
    const minutes = inMinutes(field, style.value) && rise?.how !== 'rate'
    if (minutes && !rise) {
      const most = rises.value.find((r) => r.field === field)?.max
      const top = most ? boxValue(field, most, style.value) : MOST_MINUTES
      if (shown <= 0 || shown > top) {
        errors[box] =
          shown <= 0 ? 'Enter more than 0.' : `Enter ${top.toLocaleString('en-US')} or fewer.`
        return
      }
    }
    const value = minutes ? Math.round(shown * 60) : shown
    const act = key.value
    const name = inRun.value?.name ?? 'an activity'
    if (sending[box] === typed) return
    sending[box] = typed

    const save = async (): Promise<void> => {
      // Signed out while it waited: nothing here is theirs any more.
      if (!run.value) return
      const { today, grid } = run.value
      const was = valueOn(grid, act, field, day)!
      const by = rise && risesOf(run.value, act, day).find((r) => r.field === field)?.by
      // Put back to what it was before its turn came.
      if (value === (rise ? by : was)) {
        if (drafts[box] === typed) drop(box)
        return
      }
      const running = weekOf(grid, day)?.cells[act]?.state === 'running' && !paused.value
      const change: Change = rise
        ? { type: 'set-increase', activity: act, field, [rise.how]: value }
        : { type: 'set-value', activity: act, field, value }
      const only = programmeWeekOn(grid, day)
      const res = await send(id, { change, from: day }, (next) =>
        !rise && running && only !== null && valueOn(next, act, field, day) !== value
          ? { change: { type: 'edit-week', activity: act, week: only, field, value }, from: day }
          : null,
      )
      if ('error' in res) {
        const why = minutes ? minutesWords(res.error) : res.error
        if (drafts[box] === typed) errors[box] = why
        // The page has closed, so nothing on it can say so.
        if (closed && samePerson()) sync.notice = `Your change to ${name} wasn’t saved. ${why}`
        return
      }
      if (drafts[box] === typed) drop(box)
      undoError.value = null
      const how = styleOf(res.run, act)
      const once = res.sent.change.type === 'edit-week'
      saved.value = {
        seq: Math.max(...res.run.log.map((e) => e.seq)),
        lead: rise
          ? riseText({ ...rise, by: value }, how)
          : setText(field, was, value, how, { day, today, onlyWeek: once ? only : null }),
        rest: once
          ? 'The other weeks stay as they are.'
          : weeksAhead(res.run.grid, act, field, day, how),
      }
    }
    queue(async () => {
      try {
        // Typed in again since: that number is saved as its box is left.
        if (drafts[box] === typed) await save()
      } finally {
        if (sending[box] === typed) delete sending[box]
      }
    })
  }

  /** Takes back the change just saved. */
  function undo(): void {
    const id = tracker()
    const change = savedNow.value
    if (id === null || !change || !samePerson()) return
    queue(async () => {
      const res = await send(id, {
        change: { type: 'undo', change: change.seq },
        from: firstChangeDay(run.value!),
      })
      undoError.value = 'error' in res ? res.error : null
      if (!('error' in res) && saved.value?.seq === change.seq) saved.value = null
    })
  }

  /** Saves every number still being typed, and tries again with one that didn't save. */
  function flush(): void {
    for (const box of Object.keys(drafts) as BoxKey[]) commit(box)
  }
  /** Resolves once nothing is being saved. */
  async function settled(): Promise<void> {
    while (saving.value) await last
  }

  return {
    run,
    loadError,
    live,
    ending,
    paused,
    offline: computed(() => store.offline),
    week,
    editable,
    fields,
    has,
    target,
    rises,
    perSide: computed(() => week.value?.cells[key.value]?.values?.perSide === true),
    style,
    label: (field: Field) => fieldLabel(field, style.value),
    text,
    type,
    errors,
    hasErrors,
    commit,
    flush,
    settled,
    saving,
    fromDay,
    fromLine,
    fromOptions,
    pickDay,
    saved: savedNow,
    undoError,
    undo,
    /** A change from the ChangeSheet: the line about the last box no longer tells the plan. */
    forget: () => (saved.value = null),
  }
}

export type ItemProgramme = ReturnType<typeof useItemProgramme>
