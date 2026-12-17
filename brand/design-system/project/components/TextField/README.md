A single-line input with its label always visible above it, an optional hint below, and an error that says what happened and what to do; its Plain variant is the value as words under the label, with no box (K262).

## Use

- On the Settings page and in dialogs a TextField takes the page's `--set-*` size instead, 60u tall (48px folded), its type at 19u (K51, K55).
- Field: 44px tall, `panel` fill, 1px `control-border`, `radius-sm`, `body` text in `ink`, padding `space-3`. Numbers (sets, reps, weight) add `tabular-nums` and the right `inputmode`.
- Label: `label` style in `ink`, `space-1` above the field. Always visible; a placeholder never stands in for it. The label names the thing and its unit only ("Weight in kg"); fields are not marked optional or required. When an empty field needs saying, its placeholder says what to add, in `ink-secondary`: "Add a link" in an empty Link. A placeholder is never an example value ("e.g. 12"). A hint below says what the label can't: "At least 10 characters." under a new password.
- Hint: `caption` in `ink-secondary`, `space-1` below, tied with `aria-describedby` ("At least 10 characters.").
- Error: `caption` in `error-ink` with the 16px `circle-alert` icon and words, tied with `aria-describedby`, the field set to `aria-invalid="true"` and its border to `error-ink`. The message replaces the hint and is announced (`role="alert"`) when it appears after a submit. Use it only when the problem belongs to that one field: "The passwords don't match. Type the same password in both fields." on Repeat password.
- Form-level error: when the problem belongs to more than one field and nobody can say which, the message appears once, below the fields, as an InlineMessage (error), and every field it concerns is marked `aria-invalid="true"` with its border in `error-ink` and is described by that one message (`aria-describedby` pointing at it). Sign-in works this way, because the server doesn't say whether the email or the password was wrong: "Wrong email or password. Check them and try again." under both fields, never on one of them.
- **Plain (`plain`, K262):** on an activity's page (ItemPage) every typed field takes the title's pattern (TitleField): the value as words in `ink` under the label, with no box, fill or border at rest, under the pointer or while typing, and no inset (2px above and below, `line-height` 1.5, at the page's text size). A click puts the cursor where it landed and shows no ring; the keyboard keeps the solid 2px `focus` ring. Empty, its placeholder says what to add, in `ink-secondary`: "Add equipment", "Add muscle groups", "Add a link". Invalid, the value underlines in `error-ink` (2px, 4px below the words) and the error shows under it as usual: "Enter a whole number." under Sets. The skin is `plainFieldClass`, so a bare `<input>` beside other words (Weight's number before "kg", K268) can wear it too. Use it only on a page whose fields are all plain; forms and dialogs keep the box.
- **Beside its label (`LABEL_COLUMN`, K321):** inside a page that provides it (ItemPage), the label sits at the left in a column `--label-col` wide (176u; 124px folded) and the field `--label-gap` (24u; 12px folded) to its right, on one line; a hint or an error goes under the field, in its column. Elsewhere the label stays above.
- Placeholder text, when used at all, says in two or three words what goes there or what empty means, in `ink-secondary` ("Add a link", "0" in Weight's kg); never an example value ("e.g. 12") or a sentence of instructions. A Plain field that may be left empty has one, since with no box it is the empty field's only sign (K262). ("Bodyweight" in an empty Weight in kg went with K268: Weight is a switch now.)

## States

- Hover: the border darkens to `ink`. Focus: a solid 2px `focus` outline at 2px offset. Colour changes take 120ms, none under reduced motion.
- Error: as above, until the value changes.
- Disabled: the whole field (label included) at 40% opacity, only when it truly cannot be edited.
- Plain: no change at rest, under the pointer or while typing but the text cursor. Keyboard focus: the 2px `focus` ring; pointer focus: none. Error: the value underlined in `error-ink`, the message below. Disabled: 40%, as above.

## You provide

- `label` (required), `id`, `type`, `autocomplete`, `inputmode`, the value (`v-model`), and optionally `hint` and `error` strings, and `plain` for the Plain variant. The component wires `for`, `aria-describedby` and `aria-invalid`. For a form-level error, leave `error` empty and pass `invalid` plus an `aria-describedby` naming the shared message; the field adds its own hint to that.
- Error copy that names the problem and the next step: "The passwords don't match. Type the same password in both fields." (one field), "Wrong email or password. Check them and try again." (form-level, under both fields).
