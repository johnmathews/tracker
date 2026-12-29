The top line of every page but the week: Menu, the way back by the name of where it goes, and the page's title in the middle.

## Use

- **John's pick (2026-12-23, mockup `261223-ask-and-page-heads`, Q1 A, K397).** It is the tracker's own top line, so a page opens with Menu and its title exactly where the week had them. It replaces the lone arrow of K311, which didn't say where it went.
- **On:** Ask, Programmes, a programme's overview, a plain tracker's Work page and the ProgrammeBuilder, and, folded, Settings, Profile, New tracker and Customise trackers. Not on a dialog, whose × closes it.
- **The line** runs the window's width, above the page's own column. On Ask it spans the page beside the history, and the title centres there. 28u over it on a laptop, 24u under it.
- **Menu** (Lucide `menu`, an IconButton at the week's size in `ink-secondary`) stands at the start, on the page's margin, where the week band's Menu is to the pixel. It opens the Sidebar over the page.
- **The way back** follows it: Lucide's `arrow-left` at max(18px, 19u) and the name, in `label` type at max(16px, 16u) and `ink-secondary`. Its target is as tall as Menu's. It names the screen the week will rest on: the page's own tracker (Work, a programme), else the screen the page was opened from, else the first, which is Today while it shows (K432). A programme opened from Programmes, and the builder, say "Programmes". With no screen it says "the week".
- **The title** is the page's `<h1>`, in the `display` serif at the week band's size, max(30px, 40u), centred on the window. The two sides share what room it leaves, never less than Menu and 200u each. A long tracker name is cut with an ellipsis and a long title wraps, so they never meet.
- **A line under the title** (optional), centred, in `body` `ink-secondary`: a programme's "Programme. **Week 3 of 8.** Started Fri 23 Oct, ends Sun 13 Dec.", or Work's "Work. The last eight weeks."
- **Folded,** Menu and the way back are the first line, with the page's own control at its end (Ask's history, New tracker's Cancel and Add tracker). The title is centred under them, 12px below, at 30n.

## States

| State | Look |
| --- | --- |
| At rest | The arrow and the name in `ink-secondary`, no fill. |
| Hover | The name in `ink` on a `tile`, `radius-md`. |
| Focus | A solid 2px `focus` outline at 2px offset. |
| A long name | Cut with an ellipsis; its `title` has it whole. |

## Accessibility

- The way back is a link named "Back to" and the name, which holds its visible words. Esc presses it (K323), and so does the browser's Back when the week opened the page.
- On Ask, Programmes, Work, Settings, Profile and Customise trackers, focus goes to the `<h1>` as the page opens, so a screen reader starts at its top. New tracker puts it in Name. A programme's overview and the builder don't move it. On the week again, focus is on Menu (K373).
- `ink-secondary` on `canvas` is 6.4:1 in light and 7.7:1 in dark; `ink` on `tile` is 14.4:1 and 12.0:1.
- It isn't printed, but for the title and its line.

## You provide

- `title`, `back` (the name) and `href`, and `heading-id` where something is labelled by the title.
- The `menu` slot, `end` for the page's own control, and the default slot for the line under the title.
- A `back` handler that goes back through history where the page was opened from there. In the app, `AppPageHead` does both, and fills in Menu and the name.
