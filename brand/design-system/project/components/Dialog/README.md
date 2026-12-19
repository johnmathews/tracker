A modal panel for one focused task over a dimmed page.

## Use

- **In the app, one task opens one: Keep this account** (`KeepAccountDialog.vue`, picked as 3A in the visitor demo mockup, `mockups/261205-visitor-demo`). The DemoNotice's link opens it over the page the visitor is on. Title "Keep this account"; description "Add your email and a password. Your weeks stay as they are, and the account is no longer deleted."; fields Email, Password (hint "At least 10 characters.") and Repeat password, as Create an account has them; then "Cancel" and "Keep account" (busy: "Keeping…"). A taken email shows under Email: "There’s already an account for that email. Sign out of the demo to sign in to it."; a short password under Password; passwords that differ under Repeat password ("The passwords don’t match. Type the same password in both fields."); anything else in an InlineMessage above the actions, in sign-up's words, or "Some changes on this device haven’t reached the server yet. Try again once you’re online and they’ve been sent." while the outbox holds writes. Kept, the dialog closes and the DemoNotice goes.
- The Edit exercise, Edit cardio and Edit food dialogs and their Add forms went with K104: an item's page edits an item, and the new item page adds one (ItemPage card). ConfirmDialog draws its scrim and panel from the same `scrimVariants` and `dialogPanelVariants`, and SidePanel its scrim. The first example is Edit exercise as it was before K104.
- **Scrim:** a full-viewport layer filled with `scrim` at 40% opacity. Put the opacity on the layer, never on the colour (no `color-mix`, no rgba), so the token stays the one source. The scrim appears only behind a dialog.
- **Panel:** `panel` fill, 1px `line` border (in dark there is no shadow, so the border is the edge), `radius-lg`, `shadow-overlay` (none in dark, where `panel` does the lifting). **At the page's size (K55):** max(24px, 32u) padding (`space-4` below 640px), at most max(416px, 720u) wide and 16px from each screen edge on a phone, so a dialog matches the full-size pages behind it.
- **Head:** the title in `title-2` at the page's heading size, max(22px, 27u), sentence case, naming the task ("Edit exercise" in the example), with a Close IconButton (Lucide `x`) at the row buttons' size, max(44px, 52u) with a 28u icon, at its right.
- **Sizes inside:** the Settings page's (main.css's `--set-*`): labels and text 19u, fields, segments, Steppers and buttons 60u tall (48px folded), max(16px, 20u) between fields; the field's own cards keep their shapes and colours.
- **Body:** fields with visible labels above them (TextField, and SegmentedControl as its card, `label` type on every segment, single choice with `aria-pressed`), at the sizes above. Fields are not marked optional or required; an empty field that means something says so in its placeholder: "Weight in kg" shows "Bodyweight". The example reads, in rows: Name; Sets, **Measure** (Reps, Time) and the amount; **Sides**, Weight in kg and **Times a week**, a Stepper from 0 to 7; then **Note**, a TextArea. A row wraps where it is too narrow.
- **Actions** at the end, right-aligned: secondary "Cancel", then primary (`ink` fill, K8) with a verb: "Save". They wrap rather than shrink.
- **The Page size (K319, `PageDialog.vue`).** A page in a modal: an activity's page, the new activity page and, on a laptop, New tracker (NewTrackerPage card), Settings and Profile (K339) open in it over the dimmed view.
  - **Size:** 960u wide (960px at 1280 × 800), never wider than the window less max(16px, 48u) a side, and the window's height less 48u at the top and at the bottom. Its body scrolls inside; its head stays put. `height: 'fit'` makes it as tall as its content, at most that height: New tracker's.
  - **Head:** the title at the left, then the page's actions (ItemPage's Arrange sections, a quiet Button), then ×. An activity's page draws its title, the kind ("Exercise", "New exercise"), small (`label`, `ink-secondary`), as the line over the name; New tracker's is `title-2`. Padding 20u at the top and right, max(24px, 32u) at the left; the body's max(24px, 32u).
  - **Compact (K330, `compact`),** an activity's page in the app: the head gets a 1px `line` under it and two places for the page's own parts, the name under the title and, beside them, 40u to the right, what sits by the name (ItemPage's Group field). Its padding is 10u at the top, 14u at the right, 8u at the bottom and 24u at the left; × is 40u with a 24u icon; the body's padding 24u at the sides, 12u above and 18u below. The page's compact sizes apply inside (ItemPage card). It is `height: 'fit'`, as tall as its content up to the window's height less 48u at each end. It carries `data-section-look`, the account's look for the sections (K326). Folded, the head keeps its buttons only, and the page draws its own name.
  - **Foot:** when the content has buttons (New tracker's Cancel and Add tracker; the activity modal's Add another and Delete, K332), a `line` rule over them, right-aligned, 12px apart; it stays put while the body scrolls. A foot with nothing in it doesn't show: the activity modal's is empty for a new activity until its name adds it, while arranging, and for an activity not in the week. Compact, its padding mirrors the head's, 10u above and below, 14u at the right and 24u at the left (10px, 16px and 14px folded), and its buttons take the page's control size, 36u (44px folded), with 20u icons.
  - **Wide (K339, `width: 'wide'`),** Settings on a laptop: 1120u wide (1260px at 1440 × 900), at the full height, so switching tabs never moves its edges. The head is the title "Settings" in `title-2` and ×. Under it, 16u down, a 1px `line` runs across, and the body is split (`split`): the Tabs card's upright list down the left, 208u wide with a `line` at its right edge, and the open tab's part on the right, which scrolls alone (`[data-slot="page-dialog-part"]`), 32u in from the line, 4u under the line over it. The body itself doesn't scroll in a split dialog.
  - **Narrow (K339, `width: 'narrow'`),** Profile on a laptop: 720u wide (810px at 1440 × 900) and as tall as its content (`height: 'fit'`), up to the full height. The head is the title "Profile" and ×. The page's rows sit in it with a 160u heading column, 24u above and below each, the first with no line over it and 12u above.
  - **Folded** (a phone, an iPad held upright, K26) it covers the screen with no border or radius, × at its top right, and the title is left to the page. Settings and Profile don't open in it folded: they stay pages (K339).
  - Esc, ×, a press on the scrim and, in the app, the browser's Back close it. It prints alone, as a page.
- One dialog at a time, except a ConfirmDialog asked from inside one: Sign out's question opens over Profile, on its own scrim, and Esc closes the question first. For a yes-or-no question use ConfirmDialog; for a small panel attached to a control use Popover.
- The dialog doesn't print.

## States

| State | Look |
| --- | --- |
| Open | scrim fades in, panel appears; no slide, scale or bounce. Under `prefers-reduced-motion` it appears at once. |
| Error on save | an InlineMessage (error) above the actions; the dialog stays open with the person's input |
| Busy | the primary button keeps its label and gets `aria-busy="true"` |
| Page, compact | the head with the kind, the name under it, Group beside them, a line under the head; as tall as its content (K330) |
| Page, compact, with a foot | a line over the foot; Add another (secondary) on a just-added activity, then Delete (danger) at the right end (K332, K333) |
| Page, wide | Settings: the title and ×, a line, the tabs upright down the left and the open tab's part beside them, at the full height (K339) |
| Page, narrow | Profile: the title and ×, its rows under them, as tall as its content (K339). Sign out's question opens over it on a second scrim |

## Accessibility

- Built on Reka UI's Dialog (K1), as the app's `Dialog.vue` and `PageDialog.vue` are: the panel is `role="dialog"` with `aria-modal="true"`, `aria-labelledby` pointing at the title (an `h2`), and `aria-describedby` pointing at the description when there is one (none otherwise). The scrim is Reka's overlay, `scrim` at 40% on the layer.
- On open, focus moves to the first field, not the Close button before it. Focus is trapped: Tab and Shift+Tab stay inside the dialog. Escape, the Close button and a click on the scrim close it.
- On close, focus returns to the control that opened it, without scrolling the page (K174: the dialog's work may be scrolling to what it made): the trigger, or whatever had focus when the dialog opened from code, also when the dialog mounts already open (a control that shows the dialog with what it edits).
- While it is open, the page behind is hidden from assistive technology and takes no pointer input.
- Every field has a `<label>`; a hint is linked with `aria-describedby`.
- The focus ring is a solid 2px `focus` outline at 2px offset; `focus` and `control-border` on `panel` are measured by the gate.

## You provide

The title (and, when it helps, a short description under it), for the Page size its width (page, wide or narrow), its height, whether it is compact or split and the sections' look, the content (usually a form), the primary verb and its handler, and how it opens: a trigger control, or `v-model:open` from code. The dialog finds the element to return focus to by itself.
