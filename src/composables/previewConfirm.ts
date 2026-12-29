import { nextTick, reactive, ref, shallowRef, type Ref } from 'vue'
import { sentenceCase, type Outcome, type Problem } from '@/lib/programmes'
import type { Confirmed } from '@/lib/runActions'

export interface PreviewConfirmOptions<Body, Preview, Done> {
  /** What the sheet's words and fields are in, to move focus in. */
  root: Readonly<Ref<HTMLElement | null>>
  /** Sends the body as a preview (P2): the server writes nothing. */
  preview: (body: Body) => Promise<Outcome<Preview>>
  /** Applies the body with the rev of its preview. */
  confirm: (body: Body, rev: string) => Promise<Confirmed<Done, Preview>>
  /** The field a problem's path belongs to, or null for the lines over the actions. */
  field: (path: string) => string | null
  /** The step it opens on. */
  step?: 1 | 2
}

/**
 * The two steps of a sheet that changes a running programme (ChangeSheet card, K144, K168): the
 * change, then what the server says it does, and the confirm. ChangeSheet and RunActionSheet share
 * it. Nothing is written until the confirm, which sends the preview's own body and rev; a stale rev
 * brings the fresh preview. One request at a time: a press while one is under way does nothing.
 */
export function usePreviewConfirm<Body, Preview extends { rev: string }, Done>(
  o: PreviewConfirmOptions<Body, Preview, Done>,
) {
  const step = ref<1 | 2>(o.step ?? 1)
  /** The server's preview, shown on step 2. */
  const shown = shallowRef<Preview | null>(null)
  /** The plan changed since the preview: the fresh one shows, with a line saying so. */
  const stale = ref(false)
  const busy = ref<'preview' | 'confirm' | null>(null)
  /** The server's problems by field, and the rest, or why a request failed, as lines. */
  const errors = reactive<Record<string, string>>({})
  const general = ref<string[]>([])
  /** The body the shown preview is of: the confirm sends it again, with the preview's rev. */
  let previewed: Body | null = null

  function show(problems: Problem[], message: string | null): void {
    for (const key of Object.keys(errors)) delete errors[key]
    general.value = message ? [message] : []
    for (const p of problems) {
      const where = o.field(p.path)
      if (where && !errors[where]) errors[where] = sentenceCase(p.message)
      else general.value.push(sentenceCase(p.message))
    }
  }

  /** Focus the first of `selectors` the sheet has. */
  async function focus(...selectors: string[]): Promise<void> {
    await nextTick()
    for (const selector of selectors) {
      const el = o.root.value?.querySelector<HTMLElement>(selector)
      if (el) return el.focus()
    }
  }

  /** Asks the server what `body` does. True once its preview shows; else its problems do. */
  async function ask(body: Body): Promise<boolean> {
    if (busy.value) return false
    busy.value = 'preview'
    const res = await o.preview(body)
    busy.value = null
    if (!res.ok) {
      show(res.problems, res.message)
      return false
    }
    show([], null)
    previewed = body
    shown.value = res.data
    return true
  }

  /** Step 1's Preview: on to step 2, with focus on its `summary`. */
  async function toPreview(body: Body, summary: string): Promise<void> {
    if (!(await ask(body))) return
    stale.value = false
    step.value = 2
    await focus(summary)
  }

  /**
   * The confirm. What came of it, or null when there was nothing to confirm yet: `done` with what
   * the server sent back, `stale` with the fresh preview showing, or `refused` with its problems.
   */
  async function apply(): Promise<
    { is: 'done'; data: Done } | { is: 'stale' } | { is: 'refused' } | null
  > {
    if (busy.value || !shown.value || previewed === null) return null
    busy.value = 'confirm'
    const res = await o.confirm(previewed, shown.value.rev)
    busy.value = null
    if (res.ok) return { is: 'done', data: res.data }
    if ('stale' in res) {
      show([], null)
      shown.value = res.stale
      stale.value = true
      return { is: 'stale' }
    }
    show(res.problems, res.message)
    return { is: 'refused' }
  }

  /** Back to step 1, with focus on the first of `selectors` it has. */
  async function back(...selectors: string[]): Promise<void> {
    step.value = 1
    await focus(...selectors)
  }

  return { step, shown, stale, busy, errors, general, focus, ask, toPreview, apply, back }
}
