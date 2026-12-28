The text button in three weights: primary for the one action a step exists for, secondary for the other choices beside it, and quiet for the least of them. Two more carry a colour: danger, the red Remove (K333, K384), and save, its green twin (K377).

## Use

- **Primary:** `ink` fill, `on-ink` text (K8: one colour for "act"). One per form or panel: "Sign in", "Create account", "Set password", "Add to my account", "Save".
- **Secondary:** transparent, 1px `control-border`, `ink` text. Alternatives next to a primary, or a row of equals: "Not mine", "Export", "Import…", "Retry". Full width under the sign-in form, after an "or" rule, where the planner runs the visitor demo: "Try the demo" (busy: "Starting the demo…"), with one `caption` line in `ink-secondary` under it, "Sample weeks in an account of your own. No email needed. It’s deleted after a day.", whose place an error InlineMessage takes when the demo can't start (1A, `mockups/261205-visitor-demo`).
- **Quiet:** no border, `ink` text, a `tile` fill on hover. The least likely choice or a way out: "Later", "Cancel", "This week".
- **Danger (K333):** a pale red fill, `danger-fill`, with `error-ink` words and icon, and no border. Two places only, each with `trash-2` and the word "Remove": the activity modal's foot (ItemPage), and the verb of a ConfirmDialog that takes something away (K384). `error-ink` is 6.45:1 on it in light and 6.04:1 in dark. The buttons that open such a question from a page stay secondary or quiet: the fill warns before the word is read, so it stays rare.
- **Save (K377, mockup `261222-save-grips-grouping`, 3 A):** a pale green fill, `save-fill`, with `save-ink` words and a `check` at a 2.25px stroke, and no border. Two places only, each ending something whose changes are saved already: Save at the corner of the activity modal's foot, after Remove (ItemPage), and Save at the end of Edit plan's line on a laptop (Header), max(46px, 41u) tall at max(20px, 18u). `save-ink` is 6.14:1 on it in light and 8.15:1 in dark. Forms keep the ink primary.
- Shape: `radius-md`, the `body` size at weight 600, padding `space-4` (md) or `space-3` (sm). **md** is 44px tall and the default; **sm** is 36px for dense rows on desktop only (the Banner's action), and those become md (44px) below 640px, so every target on a phone stays 44px. On the Settings page, in dialogs and for Edit plan's Add buttons a Button takes the page's control size instead, 60u (48px folded) with 19u type (K51, K54, K55). In Settings' dialog on a laptop or desktop it is 36u tall with 16u type (K411).
- **The week band** (K235, K350): the band's "View current week" (PlannerScreen) drops its frame and reads as a link after the tracker's name, max(15px, 17u) in `ink-secondary`, underlined, with a 44px press target, so it doesn't outweigh the name. It stays a Button: it acts, it doesn't go anywhere (TextLink).
- Never the `pen` colour, never a brand blue. Red only as the danger variant, green only as the save variant. An icon on its own belongs in an IconButton.
- Order, everywhere: the secondary or cancel choice first, the primary last, at the right end of the row (quiet, then secondary, then primary when all three appear). Reading order follows the same sequence.

## States

- Hover: the primary lightens toward `canvas` (a `color-mix` of `ink` and `canvas`); secondary and quiet take a `tile` fill; danger deepens to `danger-fill-hover`, where `error-ink` is 5.63:1 in light and 5.23:1 in dark; save deepens to `save-fill-hover`, where `save-ink` is 5.5:1 and 6.67:1. Colour changes take 120ms, and none under reduced motion.
- Focus: a solid 2px `focus` outline at 2px offset, from `:focus-visible` (`.is-focus` in the preview).
- Busy: full colours, `aria-busy="true"`, and the label says what is happening ("Signing in…", "Saving…", "Adding…", "Importing…"). Never fade a label someone needs to read.
- Disabled: 40% opacity, only when nothing can happen yet. Prefer a message that says what is missing.

## You provide

- The label: a verb phrase in sentence case, no exclamation mark. The app's "Add Exercise" and "Add Food" become "Add exercise" and "Add food".
- The busy label, when the action takes time.
- `variant` (`primary`, `secondary`, `quiet`, `danger`, `save`), `size` (`md`, `sm`), `type` (`button` unless it submits a form) and the click handler.
