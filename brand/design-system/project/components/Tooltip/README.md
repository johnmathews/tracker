A small ink bubble that says an icon's name in words, under the icon, while the pointer is on it or keyboard focus is. A new component of round two of the week's icons (K312; mockup `261217-edit-plan-icons`, Q6 A), built on Reka UI's Tooltip.

## Use

- For an icon-only control whose name is worth showing: the arrow back (`arrow-left`, an IconButton link at the week's size; K311), "Back to the week" on Settings, Profile, Programmes, a programme's overview, Ask, New tracker and a plain tracker's Work page, and "Back to programmes" on an overview the Programmes page opened (K161). Wrap one control; the bubble repeats its `label`.
- **The bar and the band (K336):** every icon-only control in the Header and the week band has one. Each BarAction ("Add tracker", "Delete tracker", "Settings", "Programmes", "Ask", "Print…", "Full screen", "Profile"), the week's arrows ("Previous week", "Next week"), the Edit plan toggle ("Edit plan"), and the band's + and Work. The bubble says the short name a person would read under the icon: "Add exercise" and "Work" (or "Programme" on a programme's tracker), "Delete tracker". The control's accessible name may say more, "Add exercise to Strength" or "Delete tracker, Strength", and holds the bubble's words. With Settings › Labs' **Names under the icons** on, a control that shows its name under its icon has no bubble (`disabled`); the week's arrows keep theirs.
- **A group:** the bar's tooltips share one timer (`TooltipGroup`), and so do the band's. Moving the pointer from one icon to the next within 300ms shows the next bubble at once, so reading along the bar doesn't wait 400ms at each icon. A Tooltip outside a group keeps its own timer.
- **One text button (K333):** the activity modal's Delete, whose word alone doesn't say how far it reaches. Its bubble opens 6px **over** it (`side="top"`, since the button ends the modal), on two lines, one sentence each, at most 340px wide with a 1.35 line height: "Takes it off this week and the weeks after." / "Earlier weeks keep it, with its marks and notes." A phone has no hover, so the ConfirmDialog it opens says the same. No other text button takes a tooltip.
- **Look:** `ink` fill, the words in `on-ink` at 14px, semibold, one line, `radius-sm`, 6px by 10px of padding. No border and no shadow. It opens 6px under the control, centred on it, and stays inside the screen with an 8px margin.
- **Shows:** after 400ms of hover, at once on keyboard focus (Tab), and at once when it moves from one tooltip to the next within 300ms in a group. Focus opens it only where the focus ring shows (`:focus-visible`): focus put back on a control after a mouse press, as Back to the week or a closed menu puts it, shows no bubble, as it shows no ring (K336). It hides when the pointer leaves, when focus leaves, on a press, and on **Escape**. A press on a touch screen never opens it. The bubble never takes the pointer.
- **Escape** hides the bubble and still does the page's own Escape: in the bar it leaves Edit plan, or takes focus out of the bar floated over the week, as it does with no bubble open. A dialog opened over the bar takes Escape first: the bubble listens for Escape only while it is the top layer, and it closes when focus leaves its control, which a dialog's focus does.
- It doesn't replace the accessible name: the control keeps its own `aria-label`, and the bubble adds its words as a description. A touch screen has no hover, so the name must never depend on it.
- It appears with at most a 120ms fade, none under reduced motion. It doesn't print.
- **In place:** the bubble renders right after its control, not moved to the end of the page's `<body>`: out there it sat outside every landmark, which axe reports (`region`).
- Not for words a person must read to use the page (use visible text), and not for a control that already has its words beside it, except Delete's (above). So a BarAction or an IconButton showing its name (Names under the icons) has none.

## States

| State | Look |
| --- | --- |
| Hidden | nothing; the control alone |
| Hover | the control on `tile`, the bubble under it after 400ms |
| Keyboard focus | the control's `focus` outline, the bubble under it at once |
| Escape | the bubble hides; focus stays on the control. On a page opened from the week, Escape also goes back, and the bubble goes with the page (K323) |

## You provide

- `text`: the words, the same as the control's `label` ("Back to the week"), or the short name its accessible name holds ("Add exercise" for "Add exercise to Strength"); for Delete, its two sentences split by a line break. `side` (default `bottom`; `top` for Delete), and for Delete the class that keeps the line break and caps the width. `disabled` while the control shows its own name.
- For a row of icons, a `TooltipGroup` around them, so they share one timer.
- One control in the slot, an IconButton, which keeps its `label`, or Delete's Button, which keeps its word. The control gets `aria-describedby` while the bubble is open.
- Contrast: `on-ink` on `ink` is held to 4.5:1 in both themes.
