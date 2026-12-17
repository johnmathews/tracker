A small ink bubble that says an icon's name in words, under the icon, while the pointer is on it or keyboard focus is. A new component of round two of the week's icons (K312; mockup `261217-edit-plan-icons`, Q6 A), built on Reka UI's Tooltip.

## Use

- For an icon-only control whose name is worth showing: the arrow back (`arrow-left`, an IconButton link at the week's size; K311), "Back to the week" on Settings, Profile, Programmes, a programme's overview, Ask, New tracker and a plain tracker's Work page, and "Back to programmes" on an overview the Programmes page opened (K161). Wrap one control; the bubble repeats its `label`.
- **Look:** `ink` fill, the words in `on-ink` at 14px, semibold, one line, `radius-sm`, 6px by 10px of padding. No border and no shadow. It opens 6px under the control, centred on it, and stays inside the screen with an 8px margin.
- **Shows:** after 400ms of hover, at once on keyboard focus (Tab), and at once when it moves from one tooltip to the next within 300ms. It hides when the pointer leaves, when focus leaves, on a press, and on **Escape**. The bubble never takes the pointer.
- It doesn't replace the accessible name: the control keeps its own `aria-label`, and the bubble adds its words as a description. A touch screen has no hover, so the name must never depend on it.
- It appears with at most a 120ms fade, none under reduced motion. It doesn't print.
- **In place:** the bubble renders right after its control, not moved to the end of the page's `<body>`: out there it sat outside every landmark, which axe reports (`region`).
- Not for words a person must read to use the page (use visible text), and not for a control that already has its words beside it.

## States

| State | Look |
| --- | --- |
| Hidden | nothing; the control alone |
| Hover | the control on `tile`, the bubble under it after 400ms |
| Keyboard focus | the control's `focus` outline, the bubble under it at once |
| Escape | the bubble hides; focus stays on the control. On a page opened from the week, Escape also goes back, and the bubble goes with the page (K323) |

## You provide

- `text`: the words, the same as the control's `label` ("Back to the week"). `side` (default `bottom`).
- One control in the slot, an IconButton, which keeps its `label`. The control gets `aria-describedby` while the bubble is open.
- Contrast: `on-ink` on `ink` is held to 4.5:1 in both themes.
