A row of two to five toggle buttons, exactly one chosen, for a setting whose options all fit on screen at once.

## Use

- The canonical drawing, wherever a SegmentedControl appears (the Settings page, the exercise's Dialog): On the Settings page and in dialogs it takes the page's `--set-*` size instead, 60u tall (48px folded), its type at 19u (K51, K55). In Settings' dialog on a laptop or desktop it is 36u tall with 16u type (K411). At the system's size: a 1px `control-border` outline with `radius-md` on `panel` (K405), 44px tall overall, no inset between the outline and the segments; each segment 42px tall, padding `space-4`, `radius-sm`, in `label` style (16px/22px, weight 600) in `ink`. Chosen and unchosen segments use the same type, so the width never jumps when the choice changes.
- **Single choice.** The chosen segment is quiet (K405, mockup `261223-calm-activity-modal`, Q1 A): a `tile-hover` fill inside an inset 1.5px `ink` ring (`box-shadow: inset 0 0 0 1.5px var(--ink)`), its words `ink`, never `on-ink`. It carries `aria-pressed="true"`; the others `aria-pressed="false"` and draw nothing of their own. The ring marks the choice, and the same height keeps the layout still. Measured: words 12.3:1 light and 9.6:1 dark on the fill, the ring 16.7:1 and 13.1:1 on `panel`. Pressing the chosen segment keeps it chosen: a segment never un-presses itself, so there is always exactly one choice. Never `pen`: pen means done.
- **Label:** the `role="group"` has a visible label above it in `label` style, tied with `aria-labelledby`. Inside a page that provides `LABEL_COLUMN` (ItemPage, K321) the label sits at its left instead, in a column `--label-col` wide, the control `--label-gap` to its right; a control too wide for the room wraps under its label. The one exception: when the segment words name the choice by themselves, the visible label may be left out, and the group then takes an `aria-label` instead.
- Real uses: **Theme** (System, Light, Dark; System first, as the default), **Measure** (Reps, Time, Steps, Run, K238 and K239; Reps, Time, Steps, Run, None in the programme builder's ActivityCard, K242) and **Sides** (Per set, Each side; K140). In the programme builder, a value's shape (None, Stays the same, Grows; ValueField), Grows by (the unit or %), and an exception week's Set to or % of planned (ExceptionWeekEditor).
- Two or three short options as a rule. Four or five only when each is one short word and the row fits a 375px phone, as Measure does (K242); past that the control wraps to a second row. More options, long labels, or options best told apart by a picture, take a RadioCard. A single on/off choice is a Switch.

- **After the segments:** content passed to it sits beside the segments and wraps with them. On the activity page that is Weight's kg box (K329): 8u on, at the control's height, the number and "kg" inside a 1px `control-border` box on `panel`, the same box the activity page's number fields use (K406).
- **On the activity page (K330)** it takes the page's compact size: 36u tall, 16u type, segments padded 12u. Folded it is 36px too, and each segment keeps a 44px touch area, an unseen strip 5px above and below it inside the outline (K349, mockup `261219-phone-plan-fields`). Folded, Measure, Sides and Weight sit under their labels.

## States

- Hover on an unchosen segment: `tile` fill (the chosen one is the lighter `tile-hover`, ringed). Colour changes take 120ms, none under reduced motion.
- Focus: a solid 2px `focus` outline at 2px offset on the segment, drawn above its neighbours.
- Disabled: the whole control and its label at 40% opacity, its segments `disabled`, with no hover, only when the setting cannot change or does not apply (a run's Sides, K239, K241). The chosen segment keeps its fill and ring, faded.
- On a phone the control may wrap onto two lines rather than shrink its type.

## Accessibility

- Built on Reka UI's ToggleGroup (`type="single"`), which renders exactly this: a `role="group"` of `<button aria-pressed>` segments. The app keeps the chosen value from being cleared, so the pressed segment stays pressed.
- Keyboard: Tab enters the group on one segment (the chosen one, or the last one focused) and Tab again leaves it; arrow keys move focus between segments (Reka's roving focus); Space or Enter chooses the focused segment.

## You provide

- `label` (required; an `aria-label` only under the exception above), the options as `{ value, label }`, and the chosen value (`v-model`).
- A hint under it, when it needs one: its id goes in `describedby`, which makes it the group's description (Week title, K482).
- Option labels in sentence case. Keep them short enough to sit side by side on a phone: the reps count reads "Per set" and "Each side", not "Each side, per set".
