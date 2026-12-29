import { computed, nextTick, onBeforeUnmount, reactive, ref, watch, type Ref } from 'vue'
import { programmeHref } from '@/lib/routes'
import {
  START_PREVIEW_DELAY,
  numberOf,
  sentenceCase,
  type Problem,
  type ProgrammeRecord,
  type ProgrammeSummary,
  type StartPreview,
} from '@/lib/programmes'
import { useProgrammesStore } from '@/stores/programmes'

/**
 * Preview and start, opened in place in the library (K147): a programme's name, start day and
 * parameters, with the server's plan as a live preview (P4), then the start.
 */
export function useProgrammeStart(o: {
  root: Readonly<Ref<HTMLElement | null>>
  /** Why the programme couldn't be opened, or null as one is asked for. */
  failed: (message: string | null) => void
}) {
  const store = useProgrammesStore()

  const opened = ref<ProgrammeRecord | null>(null)
  const form = reactive({ name: '', start: '', params: {} as Record<string, string> })
  const errors = reactive<Record<string, string>>({})
  const general = ref<string[]>([])
  const preview = ref<StartPreview | null>(null)
  const starting = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Each preview asked for; an answer to an older one is dropped. */
  let asked = 0

  const params = computed(() => Object.entries(opened.value?.doc.params ?? {}))

  function show(problems: Problem[], message: string | null): void {
    for (const key of Object.keys(errors)) delete errors[key]
    general.value = message ? [message] : []
    for (const p of problems) {
      const at =
        p.path === 'name' || p.path === 'start' ? p.path : /^params\.(.+)$/.exec(p.path)?.[1]
      if (at && !errors[at]) errors[at] = sentenceCase(p.message)
      else general.value.push(sentenceCase(p.message))
    }
  }

  function body() {
    return {
      start: form.start,
      params: Object.fromEntries(Object.entries(form.params).map(([k, v]) => [k, numberOf(v)])),
    }
  }

  /** The plan as the start would write it, from the server (P4), a moment after the fields change. */
  function schedulePreview(): void {
    clearTimeout(timer)
    timer = setTimeout(() => void previewNow(), START_PREVIEW_DELAY)
  }
  async function previewNow(): Promise<void> {
    const programme = opened.value!
    const mine = ++asked
    const res = await store.previewStart(programme.id, body())
    if (mine !== asked) return
    if (res.ok) {
      preview.value = res.data
      show([], null)
    } else {
      preview.value = null
      show(res.problems, res.message)
    }
  }
  watch(form, schedulePreview)
  onBeforeUnmount(() => clearTimeout(timer))

  async function open(p: ProgrammeSummary): Promise<void> {
    o.failed(null)
    const read = await store.readProgramme(p.id)
    if (!read.ok) {
      o.failed(read.message!)
      return
    }
    opened.value = read.data
    form.name = read.data.doc.name
    form.start = store.today ?? ''
    form.params = Object.fromEntries(
      Object.entries(read.data.doc.params ?? {}).map(([k, param]) => [k, String(param.default)]),
    )
    preview.value = null
    show([], null)
    schedulePreview()
    await nextTick()
    o.root.value!.querySelector<HTMLElement>('[data-testid="start-name"]')!.focus()
  }

  async function close(): Promise<void> {
    const id = opened.value!.id
    clearTimeout(timer)
    asked++
    opened.value = null
    await nextTick()
    o.root
      .value!.querySelector<HTMLElement>(
        `[data-programme="${CSS.escape(id)}"] [data-testid="library-start"]`,
      )!
      .focus()
  }

  /** Start programme: the run starts, and its overview opens. */
  async function start(): Promise<void> {
    if (starting.value) return
    starting.value = true
    const res = await store.start(opened.value!.id, { name: form.name, ...body() })
    starting.value = false
    if (!res.ok) {
      show(res.problems, res.message)
      return
    }
    clearTimeout(timer)
    location.hash = programmeHref(res.data.tracker.id)
  }

  return { opened, form, errors, general, preview, starting, params, open, close, start }
}
