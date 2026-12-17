A page's title that is also its field: a click puts the cursor in the name where it landed, in the title's own type and place, as Linear's issue title does (K257), with no fill under the pointer or while editing: the cursor alone shows it (K262).

## Use

- **Where:** an activity's name on its own page (ItemPage, K257), new and existing alike: on a new activity it is where the title goes (K258, K259).
- **Look:** the words are the title, the `title-1` serif at the page's title size (`--fs-title`, 40u; 30n folded), weight 600, `leading-tight`, in `ink`. There is no box, no pen and no Done. The field wraps as the title does, alone on its line: no chips beside it (K261).
- **No fill (K262):** nothing shows behind the name at rest, under the pointer or while editing; the text cursor under the pointer and the `ink` caret while typing are the only signs. It amends K257's `tile` fill, so the title matches every other typed field on the page (TextField's Plain). The field keeps 12u of room past the words on each side (8px folded), so the keyboard's ring clears them.
- **Saving (an activity's page):** Enter, or a click or tap away, saves the name, trimmed. Escape puts the name back as it was when editing began and leaves the field. Spaces and line breaks run together into one space: a name is one line.
- **An empty name:** Enter shows the InlineMessage error under the title, "Enter a name.", and the field stays open. A click away from an empty name puts the old name back.
- **A new activity (K258, K259):** the field starts empty, with "Name" in it in `ink-secondary` until the first letter. The cursor starts there when the page opens. Enter, or a click away from a name, adds the activity to the week's plan, and the page becomes its page in place. Enter with no name shows "Enter a name." under it; a click away or Escape leaves it empty, and nothing is added.
- **A tracker's name in Edit plan (SectionHeader card, K308):** the same field in the section title's type (`title-1` at `--fs-section`), inside the section's `<h2>`, named "Tracker name, Strength". It replaces the pen and its Done (K124). Enter or a click away saves the name, trimmed and cut to 60 characters; Escape puts it back, and Edit plan stays on. Enter on an empty name shows "Enter a name." under the title and waits; a click away from an empty name puts the old one back. Outside Edit plan the title is plain words.
- **A group's name in Edit plan (GroupRow card, K282):** the same field in the week's row-name type, named "Group name, Push Ups". Enter, a click away and Escape work as on an activity's page, but an empty name puts the old one back, as Escape does.
- Not for anything but a page's one title, a tracker's title and a group's name in Edit plan. A form's other values are TextFields.

## States

| State | Look |
| --- | --- |
| Rest | the name as the title, no fill |
| Hover | the same: no fill, the text cursor |
| Editing | the cursor where the click landed, no fill |
| Keyboard focus | the solid 2px `focus` ring at 2px offset; a click shows the cursor alone. The ring names its style (`outline-solid`): the field's `outline-none`, which hides the browser's own, also sets the style the ring reads, and left it at none until K308's build found it |
| Empty, new activity | "Name" in `ink-secondary`, the cursor before it |
| Error | "Enter a name." in `error-ink` under the title, `aria-invalid="true"` |
| Read-only | the plain title: an activity not in the week, or a programme's |

## Accessibility

- A `contenteditable="plaintext-only"` span with `role="textbox"`, inside the page's one `<h1>`, so the heading still reads as the name. It is named "Name" on an activity's page, or by the page's `label` ("Tracker name, Strength", "Group name, Push Ups"); its error links by `aria-describedby`.
- Tab reaches it; Enter saves, Escape cancels. Focus stays in the field after Enter on an empty name.
- Paste keeps the words only: formatting and line breaks go.

## You provide

- The name (`v-model`), the placeholder for a new activity ("Name"), `error` and its id, and handlers for `enter`, `escape` and `blur`. The page decides what Enter and a click away save.
