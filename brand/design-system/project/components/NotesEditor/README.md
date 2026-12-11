An activity's notes that stay formatted while you type: a click puts the cursor in the formatted words, as Linear's issue description does, with no Add notes or Edit notes to press (K254), and they are plain words like every field on the page, with no fill or box (K262).

## Use

- **Where:** the Notes section of an activity's page, new and existing alike (ItemPage, K254, K259). The week's note popover keeps NoteEditor.
- **The words:** the notes in the sans, upright, at the page's text size, max(18px, 19u), in `ink`, held to 66ch, like the details (K267). Emphasis inside them is italic. Bold, italic, code, links, bulleted and numbered lists and quotes show as they will on paper. A link is underlined in `ink`.
- **Plain words (K262):** no fill, box or border at rest, under the pointer or while typing, as the title is (TitleField). A click puts the cursor in `ink` where it landed; the cursor alone shows the notes are being edited.
- **No notes yet:** one line, the placeholder in `ink-secondary` where the first words go: "Add notes" on the activity page (`placeholder`). It replaces K237's 3-line box. Once there are words, the placeholder goes.
- **Formatting:** select words and the FormatBar offers Bold, Italic, Bulleted list, Numbered list, Link and Code (K255). On a phone the bar sits above the keyboard the whole time the notes are being edited (K256). Typing works too: "- " starts a bulleted list, "1. " a numbered one, "> " a quote, and `**bold**`, `*italic*` and `` `code` `` turn into their format once closed. ⌘B, ⌘I and ⌘E (Ctrl on Windows) toggle bold, italic and code.
- **No hint** under the notes on the activity page (K264): the FormatBar and the typed shortcuts are found by use. The `hint` prop stays for any other place, in `caption` `ink-secondary`.
- **Saving:** the editor writes the notes back as markdown on every change (K43), and emits `blur` when focus leaves them (not for the FormatBar's own Link field). The page saves on `blur`, and when it is left with the notes still focused (K259). There is no Save and no Done. Escape drops a selection, and the FormatBar with it; the cursor stays in the notes.
- **The limit:** 20,000 characters of the saved text. The count shows under the notes from 19,000 ("19,620 of 20,000 characters"); past the limit the notes show the error, "These notes are 20,140 characters. Shorten them to 20,000 or fewer to save them.", and nothing is saved until they fit.
- **A link** inside the notes opens with ⌘-click (Ctrl-click), or from the FormatBar's Link field; a plain click puts the cursor in it to edit. Paper and the week's popover open it with a plain click, as before.
- Headings, images, tables and rules are not notes' formats (K43): pasted ones arrive as plain paragraphs.

## States

| State | Look |
| --- | --- |
| Rest | the formatted notes, no fill |
| Hover | the same: no fill, the text cursor |
| Editing | the cursor where the click landed, no fill; the FormatBar over a selection (on a phone, above the keyboard) |
| Keyboard focus | the solid 2px `focus` ring at 2px offset; a click shows the cursor alone |
| No notes | "Add notes" in `ink-secondary`, one line |
| Count | "19,620 of 20,000 characters" under the notes |
| Error | the InlineMessage error in `error-ink` under the notes, `aria-invalid="true"` |
| Read-only | the formatted notes, nothing to click: an activity not in the week |

## Accessibility

- The editor is a `role="textbox"` with `aria-multiline="true"`, labelled by the Notes heading (`aria-labelledby`), its hint, count and error tied by `aria-describedby`.
- Tab reaches it. Formatting has keyboard shortcuts, and the FormatBar's buttons say their format and whether the selection has it (`aria-pressed`).
- Print shows the notes as they read; with no notes, nothing prints.

## You provide

- The notes as markdown (`v-model`), the heading's id, the `placeholder` ("Add notes"), `error` and `maxLength` (the count from 19,000), and a `blur` handler that saves them. `hint` only where a page wants one.
