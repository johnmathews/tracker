import type { AnyExtension, JSONContent } from '@tiptap/core'
import Link from '@tiptap/extension-link'
import { ListItem, OrderedList } from '@tiptap/extension-list'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import MarkdownIt from 'markdown-it'
import { Marked, Tokenizer } from 'marked'

/**
 * The notes editor's setup (NotesEditor card, K254). Notes stay markdown (K43): Tiptap reads them
 * and writes them back on every change, so the API, the week's popover and print read the same
 * text as before. It edits what a note renders (lib/markdown's renderNote): paragraphs, line
 * breaks, bold, italic, code, links, strikethrough, bulleted and numbered lists, quotes and code
 * blocks. Headings, rules and underline are not notes' formats, so it makes none.
 */

/** markdown-it's own reading of a character's name or number: "&copy;" is "©". */
const { unescapeAll } = new MarkdownIt().utils
const ENTITY = /&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});/gi

/**
 * The notes' own markdown reader, so the shared `marked` keeps its defaults. Notes render with
 * `breaks` on (markdown-it), so a single new line is a line break here too. What a note doesn't
 * render (K43) it reads as the words they are, as markdown-it does with them switched off: a
 * heading's "#", a rule's "---", raw HTML, a table, an image's "!", a checklist's "[ ]" and words
 * between single "~". Left on, the editor has no node for them, and their words would be lost or
 * changed at the next keystroke.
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
    del: (src: string) => (src.startsWith('~~') ? false : undefined),
    // marked's own list reader, told that no item is a task. Its rules are shared, so they are
    // copied for the call.
    list(src: string) {
      const { rules } = this
      this.rules = { ...rules, other: { ...rules.other, listIsTask: /(?!)/ } }
      try {
        return Tokenizer.prototype.list.call(this, src)
      } finally {
        this.rules = rules
      }
    },
    // Every named or numbered character, as markdown-it reads it. The editor decodes the common
    // ones itself, so an "&" goes to it as "&amp;".
    inlineText(src: string) {
      const token = Tokenizer.prototype.inlineText.call(this, src)
      if (!token) return token
      const text = token.text.replace(ENTITY, (name) => unescapeAll(name)).replace(/&/g, '&amp;')
      return { ...token, text }
    },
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

const WORD = /[\p{L}\p{N}]/u

/**
 * Words as markdown that reads back as the same words: a character that would start a format gets
 * a "\", and any other stays as it is, so the API and MCP read "2 * 3" and "- [ ] milk" as typed.
 * `lineStart` and `lineEnd`: whether the words begin or end their line. Beside other words with a
 * format of their own, what comes next isn't known here, so an edge counts as able to join up.
 */
function escapeWords(text: string, lineStart: boolean, lineEnd: boolean, inLink: boolean): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    const before = text[i - 1] ?? (lineStart ? ' ' : '')
    const after = text[i + 1] ?? (lineEnd ? ' ' : '')
    const alone = /\s/.test(before) && /\s/.test(after)
    const rest = text.slice(i)
    const starts =
      c === '`' ||
      (c === '*' && !alone) ||
      (c === '_' && !alone && !(WORD.test(before) && WORD.test(after))) ||
      (c === '~' && [before, after].some((n) => n === '~' || n === '')) ||
      (c === '[' && inLink) ||
      (c === ']' && (inLink || ['(', '[', ':', ''].includes(after))) ||
      (c === '\\' && /^\\(?:[!-/:-@[-`{-~]|$)/.test(rest)) ||
      (c === '&' && rest.search(ENTITY) === 0) ||
      (c === '<' && /^<(?:[a-z][a-z\d+.-]+:|[^\s<>]+@)/i.test(rest))
    out += starts ? `\\${c}` : c
  }
  if (!lineStart) return out
  // At the start of a line: a list's "-", "+" or "*", a numbered list's "1." or "1)", a quote's ">".
  return out
    .replace(/^(\s*)([-+*](?=\s|$)|>)/, '$1\\$2')
    .replace(/^(\s*\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
}

/** What `escapeWords` needs to know of one run of words in its paragraph; code stays as it is. */
function writeWords(text: string, node: JSONContent, parent?: JSONContent): string {
  const marks = (node.marks ?? []).map((m) => m.type)
  if (parent?.type === 'codeBlock' || marks.includes('code')) return text
  const line = parent?.content ?? [node]
  const at = line.indexOf(node)
  const edge = (n: JSONContent | undefined) => n === undefined || n.type === 'hardBreak'
  return escapeWords(text, edge(line[at - 1]), edge(line[at + 1]), marks.includes('link'))
}

/**
 * Markdown in and out, writing words with `writeWords`. The library's own writer escapes every
 * "[", "_" and "&", and no list or quote mark at the start of a line. Its method is private, and
 * the version is pinned: notesEditor.spec.ts fails if an update moves it.
 */
const NotesMarkdown = Markdown.extend({
  onBeforeCreate(event) {
    this.parent?.(event)
    Object.assign(this.storage.manager, { encodeTextForMarkdown: writeWords })
  },
})

/**
 * Numbered lists as marked reads them. The library's own reader also takes "A." and "i." for
 * lists, which a note never renders, and fails on a line of "1." alone. A list may start at 0.
 */
const NotesOrderedList = OrderedList.extend({
  markdownTokenizer: {
    name: 'orderedList',
    level: 'block',
    start: () => -1,
    tokenize: () => undefined,
  },
  parseMarkdown: (token, helpers) =>
    token.ordered
      ? {
          type: 'orderedList',
          attrs: { start: typeof token.start === 'number' ? token.start : 1 },
          content: helpers.parseChildren(token.items ?? []),
        }
      : [],
})

/** The library numbers a list that starts at 0 from 1: count back one for it. */
const NotesListItem = ListItem.extend({
  renderMarkdown(node, helpers, context) {
    const zero = context.parentType === 'orderedList' && context.meta?.parentAttrs?.start === 0
    return this.parent!(node, helpers, zero ? { ...context, index: context.index - 1 } : context)
  },
})

/** An address in a link: one with a space or an unpaired bracket needs "<" and ">" round it. */
function writeAddress(href: string): string {
  const plain = /^[^\s()<>]*(?:\([^\s()<>]*\)[^\s()<>]*)*$/.test(href)
  return plain ? href : `<${href.replace(/</g, '%3C').replace(/>/g, '%3E')}>`
}

/** The extensions: the starter kit without what notes don't keep, and markdown in and out. */
export function notesExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: false,
      horizontalRule: false,
      underline: false,
      link: false,
      orderedList: false,
      listItem: false,
    }),
    NotesOrderedList,
    NotesListItem,
    // A link ends where it ends: words typed after it are not linked (autolink would make it grow).
    Link.extend({
      inclusive: () => false,
      renderMarkdown: (node, helpers) => {
        const title = String(node.attrs?.title ?? '').replace(/["\\]/g, '\\$&')
        const address = writeAddress(String(node.attrs?.href ?? ''))
        return `[${helpers.renderChildren(node)}](${address}${title && ` "${title}"`})`
      },
    }).configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: 'https',
      isAllowedUri: (url) => /^https?:\/\//i.test(url) || /^mailto:/i.test(url),
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    }),
    NotesMarkdown.configure({ marked: NOTES_MARKED as unknown as typeof import('marked').marked }),
  ]
}
