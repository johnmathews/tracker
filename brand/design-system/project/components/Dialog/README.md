A modal panel for one focused task over a dimmed page.

## Use

- **In the app, one task opens one: Keep this account** (`KeepAccountDialog.vue`, picked as 3A in the visitor demo mockup, `mockups/261205-visitor-demo`). The DemoNotice's link opens it over the page the visitor is on. Title "Keep this account"; description "Add your email and a password. Your weeks stay as they are, and the account is no longer deleted."; fields Email, Password (hint "At least 10 characters.") and Repeat password, as Create an account has them; then "Cancel" and "Keep account" (busy: "Keeping…"). A taken email shows under Email: "There’s already an account for that email. Sign out of the demo to sign in to it."; a short password under Password; passwords that differ under Repeat password ("The passwords don’t match. Type the same password in both fields."); anything else in an InlineMessage above the actions, in sign-up's words, or "Some changes on this device haven’t reached the server yet. Try again once you’re online and they’ve been sent." while the outbox holds writes. Kept, the dialog closes and the DemoNotice goes.
- The Edit exercise, Edit cardio and Edit food dialogs and their Add forms went with K104: an item's page edits an item, and the new item page adds one (ItemPage card). ConfirmDialog draws its scrim and panel from the same `scrimVariants` and `dialogPanelVariants`, and SidePanel its scrim. The example is Edit exercise as it was before K104.
- **Scrim:** a full-viewport layer filled with `scrim` at 40% opacity. Put the opacity on the layer, never on the colour (no `color-mix`, no rgba), so the token stays the one source. The scrim appears only behind a dialog.
- **Panel:** `panel` fill, 1px `line` border (in dark there is no shadow, so the border is the edge), `radius-lg`, `shadow-overlay` (none in dark, where `panel` does the lifting). **At the page's size (K55):** max(24px, 32u) padding (`space-4` below 640px), at most max(416px, 720u) wide and 16px from each screen edge on a phone, so a dialog matches the full-size pages behind it.
- **Head:** the title in `title-2` at the page's heading size, max(22px, 27u), sentence case, naming the task ("Edit exercise" in the example), with a Close IconButton (Lucide `x`) at the row buttons' size, max(44px, 52u) with a 28u icon, at its right.
- **Sizes inside:** the Settings page's (main.css's `--set-*`): labels and text 19u, fields, segments, Steppers and buttons 60u tall (48px folded), max(16px, 20u) between fields; the field's own cards keep their shapes and colours.
- **Body:** fields with visible labels above them (TextField, and SegmentedControl as its card, `label` type on every segment, single choice with `aria-pressed`), at the sizes above. Fields are not marked optional or required; an empty field that means something says so in its placeholder: "Weight in kg" shows "Bodyweight". The example reads, in rows: Name; Sets, **Measure** (Reps, Time) and the amount; **Sides**, Weight in kg and **Times a week**, a Stepper from 0 to 7; then **Note**, a TextArea. A row wraps where it is too narrow.
- **Actions** at the end, right-aligned: secondary "Cancel", then primary (`ink` fill, K8) with a verb: "Save". They wrap rather than shrink.
- One dialog at a time. For a yes-or-no question use ConfirmDialog; for a small panel attached to a control use Popover.
- The dialog doesn't print.

## States

| State | Look |
| --- | --- |
| Open | scrim fades in, panel appears; no slide, scale or bounce. Under `prefers-reduced-motion` it appears at once. |
| Error on save | an InlineMessage (error) above the actions; the dialog stays open with the person's input |
| Busy | the primary button keeps its label and gets `aria-busy="true"` |

## Accessibility

- Built on Reka UI's Dialog (K1), as the app's `Dialog.vue` is: the panel is `role="dialog"` with `aria-modal="true"`, `aria-labelledby` pointing at the title (an `h2`), and `aria-describedby` pointing at the description when there is one (none otherwise). The scrim is Reka's overlay, `scrim` at 40% on the layer.
- On open, focus moves to the first field, not the Close button before it. Focus is trapped: Tab and Shift+Tab stay inside the dialog. Escape, the Close button and a click on the scrim close it.
- On close, focus returns to the control that opened it, without scrolling the page (K174: the dialog's work may be scrolling to what it made): the trigger, or whatever had focus when the dialog opened from code, also when the dialog mounts already open (a control that shows the dialog with what it edits).
- While it is open, the page behind is hidden from assistive technology and takes no pointer input.
- Every field has a `<label>`; a hint is linked with `aria-describedby`.
- The focus ring is a solid 2px `focus` outline at 2px offset; `focus` and `control-border` on `panel` are measured by the gate.

## You provide

The title (and, when it helps, a short description under it), the content (usually a form), the primary verb and its handler, and how it opens: a trigger control, or `v-model:open` from code. The dialog finds the element to return focus to by itself.
