import type { AnyExtension } from '@tiptap/core'
import Link from '@tiptap/extension-link'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import { Marked } from 'marked'

/**
 * The notes editor's setup (NotesEditor card, K254). Notes stay markdown (K43): Tiptap reads them
 * and writes them back on every change, so the API, the week's popover and print read the same
 * text as before. It edits what a note renders (lib/markdown's renderNote): paragraphs, line
 * breaks, bold, italic, code, links, strikethrough, bulleted and numbered lists, quotes and code
 * blocks. Headings, rules and underline are not notes' formats, so it makes none.
 */

/**
 * The notes' own markdown reader, so the shared `marked` keeps its defaults. Notes render with
 * `breaks` on (markdown-it), so a single new line is a line break here too. What a note doesn't
 * render (K43) it reads as the words they are, as markdown-it does with them switched off: a
 * heading's "#", a rule's "---", raw HTML, a table and an image's "!". Left on, the editor has no
 * node for them, and their words would be lost at the next keystroke.
 */
export const NOTES_MARKED = new Marked({ breaks: true, gfm: true })
NOTES_MARKED.use({
  tokenizer: {
    heading: () => undefined,
    lheading: () => undefined,
    hr: () => undefined,
    html: () => undefined,
    tag: () => undefined,
    table: () => undefined,
    // An image is a link with "!" before it: the "!" stays a letter, and the link stays a link.
    link: (src: string) => (src.startsWith('!') ? undefined : false),
  },
})

/**
 * A link's address as the FormatBar takes it: a web address, with https added to a bare site
 * ("youtube.com/x"); anything else (javascript:, data:, words) is refused with null.
 */
export function safeLink(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  // A bare word is no site: "not a link" fails the URL parse; "word" alone needs a dot.
  if (!url.hostname.includes('.') && url.hostname !== 'localhost') return null
  return withScheme
}

/** The extensions: the starter kit without what notes don't keep, and markdown in and out. */
export function notesExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({ heading: false, horizontalRule: false, underline: false, link: false }),
    // A link ends where it ends: words typed after it are not linked (autolink would make it grow).
    Link.extend({ inclusive: () => false }).configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: 'https',
      isAllowedUri: (url) => /^https?:\/\//i.test(url) || /^mailto:/i.test(url),
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    }),
    Markdown.configure({ marked: NOTES_MARKED as unknown as typeof import('marked').marked }),
  ]
}
