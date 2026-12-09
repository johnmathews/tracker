A page's title that is also its field: a click puts the cursor in the name where it landed, in the title's own type and place, as Linear's issue title does (K257).

## Use

- **Where:** an activity's name on its own page (ItemPage, K257), and the name on the new activity page, where the title goes (K258).
- **Look:** the words are the title, the `title-1` serif at the page's title size (`--fs-title`, 40u; 30n folded), weight 600, `leading-tight`, in `ink`. There is no box, no pen and no Done. The field wraps as the title does, and the chips stay beside it.
- **Under the pointer** a `tile` fill shows behind the name, reaching 12u past the words on each side (8px folded) with `radius-sm`, so nothing moves. **While editing** the fill stays. The cursor is `ink`.
- **Saving (an activity's page):** Enter, or a click or tap away, saves the name, trimmed. Escape puts the name back as it was when editing began and leaves the field. Spaces and line breaks run together into one space: a name is one line.
- **An empty name:** Enter shows the InlineMessage error under the title, "Enter a name.", and the field stays open. A click away from an empty name puts the old name back.
- **The new page (K258):** the field starts empty, with "Name" in it in `ink-secondary` until the first letter. The cursor starts there when the page opens. Enter adds the activity, as the form's other fields do. Add with no name shows "Enter a name." under it, and focus goes back to it.
- Not for anything but a page's one title. A form's other values are TextFields.

## States

| State | Look |
| --- | --- |
| Rest | the name as the title, no fill |
| Hover | the `tile` fill behind the name |
| Editing | the `tile` fill, the cursor where the click landed |
| Keyboard focus | the `tile` fill and the solid 2px `focus` ring at 2px offset; a click shows the fill alone |
| Empty, new page | "Name" in `ink-secondary`, the cursor before it |
| Error | "Enter a name." in `error-ink` under the title, `aria-invalid="true"` |
| Read-only | the plain title: an activity not in the week, or a programme's |

## Accessibility

- A `contenteditable="plaintext-only"` span with `role="textbox"`, inside the page's one `<h1>`, so the heading still reads as the name. It is named "Name" (`aria-label`); its error links by `aria-describedby`.
- Tab reaches it; Enter saves, Escape cancels. Focus stays in the field after Enter on an empty name.
- Paste keeps the words only: formatting and line breaks go.

## You provide

- The name (`v-model`), the placeholder for the new page ("Name"), `error` and its id, and handlers for Enter and Escape. The page decides what Enter and a click away save.
