One quiet line under the header that says this is a visitor demo, when it is deleted, and how to keep it.

## Use

- Only while a visitor demo's account is signed in. It shows on every page that shows the sync Banner, above it, and it can't be dismissed: the account really is deleted at that time.
- One `caption` line in `ink-secondary` on the canvas, with a 1px `line` border under it and `space-2` above and below, and `space-3` between it and what follows. No box, no fill, no icon: it says a fact, and nothing is wrong (picked as 2B in the visitor demo mockup, `mockups/261205-visitor-demo`).
- The words: "Demo account, deleted tomorrow at 21:40." then "Keep this account", which opens the keep dialog (Dialog card, "Keep this account"). The time is the visitor's local time, as "today at 09:15" or "tomorrow at 21:40", in the 24-hour clock the app uses elsewhere.
- "Keep this account" looks like a TextLink (`ink`, a 1px underline at 3px offset) inside the `ink-secondary` caption, so it reads as the one thing to press. It is a `<button>`, because it opens a dialog rather than going somewhere.
- The line wraps on a phone; the link moves to the next line whole.
- It doesn't print.
- Not for sync or email status (Banner), and not for a message about something the visitor just did (InlineMessage).

## States

| State | Look |
| --- | --- |
| Default | the line, the link underlined at 1px |
| Hover on the link | the underline thickens to 2px; no colour change |
| Focus on the link | a solid 2px `focus` outline at 2px offset around the words |

There is no busy, error or dismissed state. Once the account is kept, the line goes.

## Accessibility

- A plain paragraph, not a live region: it is there from the first paint of a demo, so nothing appears later that needs announcing.
- The link's name is its words, "Keep this account". Focus returns to it when the keep dialog closes with Cancel or Escape.
- `ink-secondary` on `canvas` and `ink` on `canvas` are measured by the gate.

## You provide

- `when`: the deletion time already written as words ("tomorrow at 21:40"), from `untilText` in `src/lib/dates.ts`.
- The `keep` handler, which opens the keep dialog.
