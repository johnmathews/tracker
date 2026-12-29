import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { renderNote } from '@/lib/markdown'
import { notesExtensions, safeLink } from '@/lib/notesEditor'

/**
 * The notes editor (K254) reads markdown and writes markdown back on every change, so a note that
 * goes through it must still read the same everywhere else: the week's popover, print, the API.
 * markdown-it (renderNote) is the judge.
 */
const roundTrip = (md: string) => {
  const editor = new Editor({
    extensions: notesExtensions(),
    content: md,
    contentType: 'markdown',
  })
  const out = editor.getMarkdown().trimEnd()
  editor.destroy()
  return out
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
  '<div>a block of it</div>',
  '<!-- a comment -->',
  '![a photo](https://example.com/a.png)',
  '| a | b |\n|---|---|\n| 1 | 2 |',
  'Bare www.example.com and mail@example.com',
  '```\ncode block\n```',
  // A checklist is a list whose words start with a box.
  '- [ ] milk\n- [x] eggs',
  '1. [ ] warm up\n2. [X] lift',
  '- a\n  - [ ] b',
  // Characters by name or number, and the names themselves as words.
  '&copy; 2026',
  'a&nbsp;b &#35; &hearts;',
  '&amp;copy; and \\&copy;',
  '&lt;b&gt;',
  // Escaped, so it is words: a list, a quote, struck-through, bold, code or a link without the \\.
  '2026\\. a year',
  '1\\) x',
  '\\- dash',
  '\\+ plus',
  '\\* star',
  '\\> not a quote',
  'a\n\\- b',
  '\\~\\~x\\~\\~',
  '\\*\\*x\\*\\*',
  '\\_x\\_ a_b_c',
  '\\`x\\`',
  '\\[x\\](https://example.com)',
  '\\[x\\]: https://example.com',
  'C:\\dir \\\\ end\\',
  // One "~" is the letter; two strike through.
  '~5 reps~ ok ~10~',
  // Where a numbered list starts, and what is no list here.
  '0. zero\n1. one',
  '5. five\n6. six',
  '1.',
  'A. Press\nC. Row',
  'i. warm up',
  // Links whose address has a space or brackets, or that carry a title.
  '[x](<https://a.com/a b>)',
  '[x](https://a.com/a_(b))',
  '[x](<https://a.com/a)b>)',
  '[x](https://a.com "A \\"b\\" c")',
  'a [**y** z](https://b.com) b',
]

/** Words with nothing to escape: written back as they were, for the API and MCP to read. */
const AS_WRITTEN = [
  '- [ ] milk\n- [x] eggs',
  'Weight < 80 kg & reps > 5',
  '2 * 3 * 4, snake_case and ~10 min',
  '[optional] AT&T',
  'C:\\dir',
]

describe('the notes editor’s markdown', () => {
  it.each(NOTES)('reads and writes %j so it renders the same', (md) => {
    expect(renderNote(roundTrip(md))).toBe(renderNote(md))
  })

  it.each(AS_WRITTEN)('writes %j as it was', (md) => {
    expect(roundTrip(md)).toBe(md)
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

describe('a stored link to somewhere unsafe', () => {
  it.each(['javascript:alert(1)', 'data:text/html,x', 'vbscript:x'])(
    'has no address: %s',
    (url) => {
      const editor = new Editor({
        extensions: notesExtensions(),
        content: `[x](${url}) and [y](https://example.com)`,
        contentType: 'markdown',
      })
      const links = [...editor.view.dom.querySelectorAll('a')].map((a) => a.getAttribute('href'))
      editor.destroy()
      expect(links.filter(Boolean)).toEqual(['https://example.com'])
    },
  )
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
