An activity's notes that stay formatted while you type: a click puts the cursor in the formatted words, as Linear's issue description does, with no Add notes or Edit notes to press (K254).

## Use

- **Where:** the Notes section of an activity's page and of the new activity page (ItemPage, K254). The week's note popover keeps NoteEditor.
- **The words:** the notes in the `note` style (Source Serif 4 italic) at the page's text size, max(18px, 19u), in `ink`, held to 66ch. Bold, italic, code, links, bulleted and numbered lists and quotes show as they will on paper. A link is underlined in `ink`.
- **Under the pointer** a `tile` fill shows behind the notes, reaching 12u past them (8px folded) with `radius-sm`, so nothing moves. **While editing** the fill stays, with the cursor in `ink` where the click landed.
- **Formatting:** select words and the FormatBar offers Bold, Italic, Bulleted list, Numbered list, Link and Code (K255). On a phone the bar sits above the keyboard the whole time the notes are being edited (K256). Typing works too: "- " starts a bulleted list, "1. " a numbered one, "> " a quote, and `**bold**`, `*italic*` and `` `code` `` turn into their format once closed. ⌘B, ⌘I and ⌘E (Ctrl on Windows) toggle bold, italic and code.
- **No notes yet:** the open box, 3 lines tall (K237): `tile` fill, 1px `control-border` (`ink` under the pointer), `radius-sm`, 14px padding. There is no placeholder: notes belong to the person and are never asked for (voice.md). Once there are words, the box gives way to the formatted notes.
- **The hint** under the notes, in `caption` `ink-secondary`: "Select words to format them. “- ” starts a list, and **bold** works as you type."
- **Saving:** the notes save as you type, as markdown, the way they always have (K43); the API and every other place that shows notes read the same text. There is no Save and no Done. Escape drops a selection, and the FormatBar with it; the cursor stays in the notes.
- **The limit:** 20,000 characters of the saved text. The count shows under the hint from 19,000 ("19,620 of 20,000 characters"); past the limit the hint becomes TextArea's error, "These notes are 20,140 characters. Shorten them to 20,000 or fewer to save them.", and nothing is saved until they fit.
- **A link** inside the notes opens with ⌘-click (Ctrl-click), or from the FormatBar's Link field; a plain click puts the cursor in it to edit. Paper and the week's popover open it with a plain click, as before.
- Headings, images, tables and rules are not notes' formats (K43): pasted ones arrive as plain paragraphs.

## States

| State | Look |
| --- | --- |
| Rest | the formatted notes, no fill |
| Hover | the `tile` fill behind them |
| Editing | the `tile` fill, the cursor, the FormatBar over a selection (on a phone, above the keyboard) |
| Keyboard focus | the fill and the solid 2px `focus` ring at 2px offset |
| No notes | the 3-line box, empty |
| Count | "19,620 of 20,000 characters" under the hint |
| Error | the error in `error-ink` in place of the hint, `aria-invalid="true"` |
| Read-only | the formatted notes, no fill, nothing to click: an activity not in the week |

## Accessibility

- The editor is a `role="textbox"` with `aria-multiline="true"`, labelled by the Notes heading (`aria-labelledby`), its hint, count and error tied by `aria-describedby`.
- Tab reaches it. Formatting has keyboard shortcuts, and the FormatBar's buttons say their format and whether the selection has it (`aria-pressed`).
- Print shows the notes as they read, without the fill.

## You provide

- The notes as markdown (`v-model`), the heading's id, the hint, `error` and `maxLength` (from 19,000). The page saves what the editor emits.
