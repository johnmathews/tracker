Arrange trackers, at `#/arrange-trackers`: the account's trackers in the week's order, each moved by its grip, and the first one is the one the app opens on (K431, mockup `261228-arrange-trackers`, A).

## Use

- **Opening it:** the Sidebar's "Arrange trackers" (`list-ordered`, in its Manage trackers group, under New tracker, key R).
- **On a laptop:** a modal, the Dialog card's narrow Page size, 720u wide and as tall as its content. Its head holds "Arrange trackers" in `title-2` and ×. There is no foot: a move is saved as the tracker is put down. Esc, ×, a press on the scrim and the browser's Back close it.
- **Folded (a phone, an iPad held upright):** a page of its own under the page's top line (PageHead card), on `canvas`.
- **The line under the title:** "The app opens on the first tracker." in the page's text size, `ink-secondary`, centred folded.
- **The rows:** one per tracker, at least 72u tall, a `line` rule between them and none after the last. Each is a RowGrip, then the tracker's name in the page's text at 600 over a line in `caption` `ink-secondary`, worded as New tracker's list is ("Food · 5 activities", "Strength · a programme, week 1 of 8").
- **"Opens first":** a tag at the end of the row of the tracker the app opens on, `label` in `ink` on `tile`, `radius-sm`, 2px by 8px. It is the first row, or the first whose start week has come. During a drag it stays with the place, so it says at once which tracker would open.
- **Which trackers:** every one that shows this week or in a later one, a programme's too. A deleted tracker and a programme that is over are left out, and come after the others in the weeks that still show them.
- **A drag** is the RowGrip card's: after 4px the row lifts onto `panel` with a 1px `line` edge, `radius-sm` and the overlay shadow. It keeps to the list. The others make room (160ms) once its edge passes their middle. Near the top or foot of what scrolls, that scrolls under it.
- A new tracker and a new programme go last.

## States

| State | Look |
| --- | --- |
| Opened | the trackers in the week's order; focus on the first grip, or folded on the `<h1>` |
| Carried | the row lifted, its grip pressed |
| One tracker | its row, with no grip |
| No trackers | "There are no trackers to arrange." in place of the line and the list |

## Accessibility

- On a laptop a modal dialog named by its title. Folded, one `<h1>`. The rows are an `<ol>`, so their places are said.
- The keyboard is the RowGrip's: Space picks a tracker up, ↑ and ↓ move it (240ms), Space puts it down and saves, Escape puts it back and leaves the dialog open.
- A polite live region says each step: "Food picked up, 1 of 4. Up and Down move it.", "Food, 2 of 4.", "Food put down.", "Food put back."
- Reduced motion: nothing slides.
- "Opens first" is `ink` on `tile`, over 11:1 in both themes.

## You provide

The trackers in order with their lines, the one the app opens on, and what saving an order does.
