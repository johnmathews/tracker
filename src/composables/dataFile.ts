import { ref } from 'vue'
import { useAskStore } from '@/stores/ask'
import { useProgrammesStore } from '@/stores/programmes'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { request } from '@/lib/api'
import { useImportSummary } from '@/composables/importSummary'
import { APP_NAME } from '@/lib/app'
import { pickedText } from '@/lib/pickedFile'
import { isRecord } from '@/lib/storage'
import { downloadExport, parseExport, type ExportData, type ParseError } from '@/lib/transfer'

const IMPORT_ERRORS: Record<ParseError | 'read', string> = {
  json: `That file isn’t a ${APP_NAME} export.`,
  format: `That file isn’t a ${APP_NAME} export.`,
  version:
    'That export comes from a newer version of the app. Reload this page, then import it again.',
  read: 'That file couldn’t be read.',
}

const IMPORT_FAILED: Record<
  'offline' | 'server' | 'auth' | 'quota' | 'too-large' | 'error',
  string
> = {
  offline: 'Can’t reach the server, so nothing was imported. Try again when you’re online.',
  server: 'The server had a problem, so nothing was imported. Try again in a while.',
  auth: 'Your session has ended. Sign in again, then import the file.',
  quota: 'Your account is full, so nothing was imported.',
  'too-large': 'That file is larger than 6 MB, the most an import can be, so nothing was imported.',
  error: 'The server refused the import, so nothing changed. Try again, or export a new file.',
}

const EXPORT_WITHOUT_HISTORY =
  'Exported without your Ask conversations and programmes, because the server couldn’t be reached.'

const IMPORTED_WITHOUT_ORDER =
  'Imported, without the file’s order of programmes. It comes in only when you have no order and every programme in it is new.'

/** Settings › Your data: saving everything to a file, and adding a file to the account. */
export function useDataFile() {
  const ask = useAskStore()
  const programmes = useProgrammesStore()
  const session = useSessionStore()
  const sync = useSyncStore()
  /** A parsed file waiting for "Import". */
  const pending = ref<ExportData | null>(null)
  const notice = ref<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null)
  const importing = ref(false)
  const summary = useImportSummary()

  /**
   * The plans, marks, item details and settings as this device has them, unsynced changes included, plus Ask's
   * conversations, the programme library, the runs and their order, which only the server keeps: its
   * own export carries them (docs/api.md §3), so one read fetches them all. Without a server the file still
   * downloads, without them, and says so.
   */
  async function exportData(): Promise<void> {
    notice.value = null
    const file = sync.exportFile()
    const res = await request<Record<string, unknown>>('GET', '/export', undefined, {
      'X-Expected-User': session.user ?? '',
    })
    // A file without a list reads as one from before it (transfer.ts), so none means no key.
    const lists = ['conversations', 'programmes', 'runs'].flatMap((key) => {
      const list = res.ok ? res.data[key] : undefined
      return Array.isArray(list) && list.length ? [[key, list]] : []
    })
    const order = res.ok && isRecord(res.data.order) ? { order: res.data.order } : {}
    downloadExport({ ...file, ...(Object.fromEntries(lists) as object), ...order })
    if (!res.ok) notice.value = { tone: 'info', text: EXPORT_WITHOUT_HISTORY }
  }

  async function onFile(ev: Event): Promise<void> {
    const picked = await pickedText(ev)
    if (picked === null) return
    pending.value = null
    notice.value = null
    if (picked === 'failed') {
      notice.value = { tone: 'error', text: IMPORT_ERRORS.read }
      return
    }
    const result = parseExport(picked.text)
    if (!result.ok) {
      notice.value = { tone: 'error', text: IMPORT_ERRORS[result.error] }
      return
    }
    // The summary counts only the file's conversations and programmes the account doesn't have yet.
    await Promise.all([
      result.data.conversations?.length ? ask.loadList() : null,
      result.data.programmes?.length ? programmes.loadPage() : null,
    ])
    if (!summary.addsAnything(result.data)) {
      notice.value = {
        tone: 'success',
        text: 'Nothing new: everything in that file is already here.',
      }
      return
    }
    pending.value = result.data
  }

  /** Merge the file on the server (one request, never deleting), then show the result. */
  async function confirmImport(data: ExportData): Promise<void> {
    if (importing.value) return
    importing.value = true
    const outcome = await sync.importFile(data)
    importing.value = false
    if (outcome.ok) {
      pending.value = null
      // The server leaves out an order whose programmes didn't all come in with it.
      notice.value =
        outcome.added.order === false
          ? { tone: 'info', text: IMPORTED_WITHOUT_ORDER }
          : { tone: 'success', text: 'Imported.' }
    } else {
      notice.value = { tone: 'error', text: IMPORT_FAILED[outcome.code] }
    }
  }

  /** Cancel, on the question an import asks first. */
  function cancelImport(): void {
    pending.value = null
  }

  return {
    pending,
    notice,
    importing,
    describe: summary.describe,
    exportData,
    onFile,
    confirmImport,
    cancelImport,
  }
}
