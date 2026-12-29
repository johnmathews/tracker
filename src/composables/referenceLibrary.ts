import { computed, ref } from 'vue'
import { useConfirm } from '@/composables/useConfirm'
import { type SharedPreview, type SharedSummary } from '@/lib/programmes'
import { copyQuestion } from '@/lib/sharedLibrary'
import { useProgrammesStore } from '@/stores/programmes'

/**
 * Programmes › Reference: the shared library (K171, docs/specs/2026-11-19-shared-library.md §7),
 * with Preview on a row and Copy to library, from the row or from the preview.
 */
export function useReferenceLibrary(o: { landOn: (copyId: string) => Promise<void> }) {
  const store = useProgrammesStore()
  const { confirm } = useConfirm()

  /** Why a copy or a Preview on the Reference tab failed, said on that tab (K177). */
  const referenceNote = ref<string | null>(null)

  /** The shared programmes copied on this visit: each one's button reads Added to library (K172). */
  const copied = ref<ReadonlySet<string>>(new Set())

  /**
   * Copy to library: asks first, then makes a plain copy of the user's own (S4), listed first above
   * (K172). The row's button then reads Added to library. It still copies, after the question, which
   * now says the library already has one.
   */
  async function copyShared(p: SharedSummary): Promise<void> {
    referenceNote.value = null
    if (!(await confirm(copyQuestion(p.name, store.library ?? [])))) return
    const res = await store.copyShared(p.id)
    if (!res.ok) {
      referenceNote.value = res.message!
      return
    }
    await copiedNow(p.id, res.data.id)
  }

  /**
   * A copy made: the row's button reads Added to library, and the page scrolls to the copy, first in
   * the library, with focus on its name (K174). A dialog that asked has already closed, and gives
   * focus back without scrolling, so the scroll isn't cut short.
   */
  async function copiedNow(sharedId: string, copyId: string): Promise<void> {
    copied.value = new Set(copied.value).add(sharedId)
    await o.landOn(copyId)
  }

  /* ---- Preview on a shared row (K173): a Dialog with the plan and the activities. ---- */

  /** The shared programme Preview opened, with the server's preview; shown while `previewOpen`. */
  const previewing = ref<SharedPreview | null>(null)
  const previewOpen = ref(false)
  const previewError = ref<string | null>(null)
  const previewBusy = ref(false)
  /** Said in the Dialog when the library already has a programme of that name (K172). */
  const previewWarning = computed(() => {
    const p = previewing.value?.programme
    if (!p) return null
    const asked = copyQuestion(p.name, store.library ?? [])
    return asked.message.startsWith('Your library') ? asked.message : null
  })

  async function openPreview(p: SharedSummary): Promise<void> {
    referenceNote.value = null
    const res = await store.previewShared(p.id)
    if (!res.ok) {
      referenceNote.value = res.message!
      return
    }
    previewing.value = res.data
    previewError.value = null
    previewOpen.value = true
  }

  /** Copy to library from the Dialog: the Dialog was the look, so it copies without asking again. */
  async function copyFromPreview(): Promise<void> {
    const p = previewing.value?.programme
    if (!p || previewBusy.value) return
    previewBusy.value = true
    const res = await store.copyShared(p.id)
    previewBusy.value = false
    if (!res.ok) {
      previewError.value = res.message!
      return
    }
    previewOpen.value = false
    await copiedNow(p.id, res.data.id)
  }

  return {
    referenceNote,
    copied,
    copyShared,
    previewing,
    previewOpen,
    previewError,
    previewBusy,
    previewWarning,
    openPreview,
    copyFromPreview,
  }
}
