import { computed, ref } from 'vue'
import { pickedText } from '@/lib/pickedFile'
import { type Problem } from '@/lib/programmes'
import { useProgrammesStore } from '@/stores/programmes'

/** Programmes › Add: a programme's JSON, pasted or from a file, sent to the validator. */
export function useProgrammeAdd(o: { added: (name: string) => void }) {
  const store = useProgrammesStore()

  const json = ref('')
  const problems = ref<Problem[]>([])
  const message = ref<string | null>(null)
  const checking = ref(false)
  const hasProblems = computed(() => problems.value.length > 0 || message.value !== null)

  /** Check and add (spec §3.4): every problem at once, with its path; the text stays as it was. */
  async function check(): Promise<void> {
    if (checking.value) return
    checking.value = true
    const res = await store.addProgramme(json.value)
    checking.value = false
    if (!res.ok) {
      problems.value = res.problems
      message.value = res.message
      return
    }
    problems.value = []
    message.value = null
    json.value = ''
    o.added(res.data.name)
  }

  async function onFile(ev: Event): Promise<void> {
    const picked = await pickedText(ev)
    if (picked === null) return
    problems.value = []
    message.value = picked === 'failed' ? 'That file couldn’t be read.' : null
    if (picked !== 'failed') json.value = picked.text
  }

  return { json, problems, message, checking, hasProblems, check, onFile }
}
