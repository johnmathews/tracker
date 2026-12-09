import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import type { marked } from 'marked'
import { renderNote } from '@/lib/markdown'
import { NOTES_MARKED, notesExtensions, safeLink } from '@/lib/notesEditor'

/**
 * The notes editor (K254) reads markdown and writes markdown back on every change, so a note that
 * goes through it must still read the same everywhere else: the week's popover, print, the API.
 * markdown-it (renderNote) is the judge.
 */
const manager = () =>
  new MarkdownManager({
    extensions: notesExtensions(),
    marked: NOTES_MARKED as unknown as typeof marked,
  })
const roundTrip = (md: string) => {
  const m = manager()
  return m.serialize(m.parse(md))
}

const NOTES = [
  'Hinge from the hips.\nLet the bell float.',
  'One\n\nTwo',
  '- **Breathe out** at the top\n- Grip loose',
  '1. First\n2. Second',
  'The [RKC video](https://www.youtube.com/watch?v=YSxHifyI6s8) shows the *hip snap* well.',
  'See https://example.com for more',
  '> a quote\n\nafter',
  'Use `code` here_and_there * star 5*3',
  'Tempo 3-1-1, 2 × 8 @ 20 kg',
  '~~old~~ new',
  '# Not a heading',
  '---',
  '<b>raw</b> stays text',
  '![a photo](https://example.com/a.png)',
  '| a | b |\n|---|---|\n| 1 | 2 |',
  'Bare www.example.com and mail@example.com',
  '```\ncode block\n```',
]

describe('the notes editor’s markdown', () => {
  it.each(NOTES)('reads and writes %j so it renders the same', (md) => {
    expect(renderNote(roundTrip(md))).toBe(renderNote(md))
  })

  it('keeps the words of a line of dashes under a line, as a paragraph of its own', () => {
    // markdown-it, with rules off, keeps "---" on the line after "Week 2"; marked's paragraph
    // stops at it. The words stay, a paragraph apart: nothing a note says is lost.
    expect(roundTrip('Week 2\n---')).toBe('Week 2\n\n---')
  })

  it('writes an empty note as nothing', () => {
    expect(roundTrip('')).toBe('')
  })

  it('keeps a line break inside a paragraph (notes render with breaks on)', () => {
    expect(renderNote(roundTrip('a\nb'))).toContain('<br>')
  })

  it('has no headings, rules, images or tables to make (K43)', () => {
    const names = notesExtensions().map((e) => e.name)
    expect(names).not.toContain('heading')
    expect(names).not.toContain('horizontalRule')
    expect(names).not.toContain('underline')
  })
})

describe('typing in the notes', () => {
  it('ends a link where it ends: words typed after it are not linked', () => {
    const editor = new Editor({
      extensions: notesExtensions(),
      content: '[Form video](https://example.com/v)',
      contentType: 'markdown',
    })
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    editor.commands.insertContent(' then more')
    expect(editor.getMarkdown()).toBe('[Form video](https://example.com/v) then more')
    editor.destroy()
  })
})

describe('safeLink', () => {
  it('takes a web address', () => {
    expect(safeLink('https://example.com/a')).toBe('https://example.com/a')
    expect(safeLink(' http://example.com ')).toBe('http://example.com')
  })

  it('adds https to a bare site', () => {
    expect(safeLink('youtube.com/watch?v=1')).toBe('https://youtube.com/watch?v=1')
  })

  it('refuses anything that is not the web', () => {
    expect(safeLink('javascript:alert(1)')).toBeNull()
    expect(safeLink('data:text/html,x')).toBeNull()
    expect(safeLink('')).toBeNull()
    expect(safeLink('not a link')).toBeNull()
    expect(safeLink('word')).toBeNull()
    expect(safeLink('http://localhost/x')).toBe('http://localhost/x')
  })
})
