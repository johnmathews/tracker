# Arrange trackers

**Question:** where a person puts their trackers in order. The first one is the one the app opens on, in
every option, so there is no separate setting for it. The week and its screens stay as they are.

**Status:** decided, 2026-12-28: A (K431)

**Link:** https://claude.ai/artifact/9yfMXYdi4Z9HsQkJid7a79 (slug `48b26596-ffe9-422c-b7bf-aa9bd6489598`)

`proto.js` and `proto.css` draw every window; `try.html` is one window at full size. The names in it are
sample data.

## Options

- **A.** An Arrange trackers page, from the sidebar's Manage trackers group, under New tracker, with the
  key R and Lucide's `list-ordered`. A dialog on a laptop (the Dialog card's narrow Page size, 720u), a
  page on a phone. Rows of 72px: the RowGrip, the name, the kind and size, and "Opens first" on the top
  one. A drop saves. (Recommended: it works the same on every screen, and leaves the menu short.)
- **B.** The trackers as the sidebar's first group: a press goes to one, its grip moves it. No other page.
  Costs: with four trackers the menu scrolls on a 1280 × 800 laptop and a 390 × 780 phone, and grows with
  every tracker. A phone on its side has no column free for the list.

## Decision

John picked A on 2026-12-28 ("A. Its own page (Recommended)"). K431.

Built with the system's own text sizes, so a name on a phone is 18px where the mockup drew 19px. A tracker
alone has no grip.

## Rounds

- **1, 2026-12-28:** the first options.
