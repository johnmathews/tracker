A small bar of formats for the words selected in the notes, so nobody has to know markdown: Bold, Italic, Bulleted list, Numbered list, Link and Code (K255).

## Use

- **Where:** NotesEditor, the notes of an activity's page and the new activity page.
- **Panel (K255, option A of the mockup `261209-inline-edit`):** the Menu card's skin: `panel` fill, 1px `line` border, `radius-lg`, `shadow-overlay` (none in dark), 4px padding, 2px between buttons.
- **Buttons:** six IconButton-like squares, 44px with 22px Lucide icons in `ink` at stroke 1.5, `radius-md`: `bold`, `italic`, `list`, `list-ordered`, `link`, `code`. Under the pointer a `tile` fill. **Pressed** (the selection has that format) is `ink` with `on-ink`, as SegmentedControl's choice. Pressing a format toggles it on the selection; pressing a pressed one takes it off.
- **Link:** pressing it turns the bar into a field, "Paste a link", 260px, TextField's skin at 16px, with a quiet Button "Add". Enter or Add makes the selected words a link to that address (http or https only); Escape goes back to the buttons and changes nothing. On a link, Link is pressed, and pressing it takes the link off.
- **An address it can't use (K480, option A of the mockup `261229-link-refused`):** an InlineMessage (error) under the field, "That isn’t a web address. Paste another.", or "Paste a web address first." when it is empty. The field's border is `error-ink`, and it keeps focus and its words. The message goes as soon as they change. The bar grows by the message's line and no wider: upwards, so it never covers the selected words.
- **On a laptop:** the bar shows 10px over the selected words, centred on them, kept 8px inside the window; with no room above it shows under them. It shows only while words are selected in the notes, and goes when the selection does.
- **On a phone or a tablet held with a finger (K256, option A):** the bar sits on top of the keyboard, full width, the whole time the notes are being edited, with no fill rounding: a 1px `line` along its top, `panel` fill, the buttons spread across. It needs no selection, so Bold or a list can start before typing. iOS keeps its own Copy and Paste menu over the selection.
- Pressing a button keeps the cursor and the selection in the notes: the keyboard stays up.

## States

| State | Look |
| --- | --- |
| Rest | the six buttons on the panel |
| Hover | a button's `tile` fill |
| Pressed | `ink` fill, `on-ink` icon |
| Link | the "Paste a link" field and Add |
| Link refused | the field's border in `error-ink`, the message under it |
| Docked | full width above the keyboard, a `line` along its top |
| Keyboard focus | a button's solid 2px `focus` ring |

## Accessibility

- `role="toolbar"`, named "Format". Each button is named for its format ("Bold", "Numbered list") and carries `aria-pressed`.
- The bar never takes focus from the notes on a press. ⌘B, ⌘I and ⌘E do the same as Bold, Italic and Code from the keyboard.
- The link field is named "Link". Refused, it has `aria-invalid`, and `aria-describedby` names the message, which is a `role="alert"`.

## You provide

- Which formats the selection has, and a handler for each press. Where the bar sits (over a selection or docked) is NotesEditor's.
