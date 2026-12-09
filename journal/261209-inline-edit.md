# Notes and the name, edited where they stand

> Purpose
>
> Records K254 to K258, built 2026-12-09 in engineering-team run manual-20261209T165033Z: an
> activity's notes stay formatted while you type, with a bar for selected words, and its name is
> its title field, after Linear's issue page.

## 1. The request

John asked why Notes on an activity's page still needed "Edit notes". K237 had opened Notes only
on the new item page; the page of an existing activity kept its button, as K237 said. He then
asked for Linear's pattern across both pages:

- A click on the formatted notes puts the cursor where it landed, and they stay formatted while
  you type ("stay formatterd, like in linear").
- Selected words get a formatting bar, so nobody has to know markdown.
- A click on the activity's title renames it, as Linear's issue title does.

## 2. The mockup

`brand/design-system/mockups/261209-inline-edit`, two rounds on one link, with a live prototype.
John picked:

| Choice | Pick | Decision |
| --- | --- | --- |
| Notes | 1B, formatted while editing | K254 |
| The bar's look | 4A, the Menu card's panel | K255 |
| The bar on a phone | 5A, docked above the keyboard | K256 |
| The name | 2A, the name is the field | K257 |
| The new page | 3A, the name where the title goes | K258 |

## 3. What was built

- **Three primitives, cards first:** TitleField, NotesEditor and FormatBar in the design system,
  then `src/components/ui/`, each with a spec and a style-guide section.
- **The editor is Tiptap**, pinned exactly (3.35.0) with `marked` 17.0.6. Notes stay markdown
  (K43), so the API, the week's popover and print need no change. `src/lib/notesEditor.ts` holds
  the setup: the starter kit without headings, rules and underline, and the notes' own `marked`
  reading with `breaks` on.
- **ItemPage:** the TitleField in the `<h1>`, and the NotesEditor for an activity in the week.
  The pen, Done, Add notes and Edit notes are gone. An activity not in the week keeps the
  read-only title and notes.
- **NewItemPage:** the name's TitleField where the title goes, and the NotesEditor's empty box.

## 4. What was learned

- **Round-trip fidelity is the risk, and a test pins it.** marked parses headings, rules, raw
  HTML, tables and images, which the notes' markdown-it leaves as text. The editor has no node
  for them, so without a fix their words vanished at the first keystroke. The notes' `marked`
  switches those tokenizers off. One case still differs: "Week 2" over a line of "---" comes back
  as two paragraphs. The words survive, a paragraph apart.
- **A list ends its markdown with a blank line**, so the editor trims what it writes, as the store
  does.
- **Under jsdom**, Tiptap's `focus()` waits for a frame that never paints, and ProseMirror
  measures ranges jsdom can't lay out. The specs focus the element and stub the measuring
  (`notesKit.ts`).
- **On macOS, End doesn't move the cursor** in editable text, so the e2e rename test clicks at the
  name's end, as a person does.
