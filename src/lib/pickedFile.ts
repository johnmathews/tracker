/**
 * The text of the file a file field's `change` brought: null for no file, `failed` for one that
 * couldn't be read. The field is cleared, so that choosing the same file again (once it is fixed)
 * still fires `change`.
 */
export async function pickedText(ev: Event): Promise<{ text: string } | 'failed' | null> {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return null
  try {
    return { text: await file.text() }
  } catch {
    return 'failed'
  }
}
