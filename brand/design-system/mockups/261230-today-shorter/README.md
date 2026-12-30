# Today, shorter and wider

**Question:** how Today fits its window without scrolling. John, on the shipped screen: "there is too much wasted space and
i have to scroll to see stuff. we can completely remove the "Planned for Wed 30 Dec" text ... we can also remove the "Two of
six done" text ... lets choose a layout that is wider and shorter - we put the notes "2 sets of 15" to the side of the
activity name, not underneath it. we could also experiment with two columns in the bodyweight tile".

**Status:** picked, 2026-12-30: C is the look for everybody, and B a choice in Settings › Labs (K508, K509). John: "lets do
C, and put an option for B in the labs section".

**Link:** https://claude.ai/artifact/JFYsfS1b54x7X7ESTtghXf (slug `8bb369a9-3176-421f-9765-235d9bc133da`)

`proto.js` and `proto.css` draw every window, live, with John's own list for Wed 30 December in a window the shape of the
screenshot (1764 × 874 at `--u` 1).

## Options

In all three the heading over the planned tiles is gone, count and all, a planned tile has each plan beside its name, and the
two lists are 32u apart, not 48u. Any day this week keeps its heading, and its plans under the names: beside them, the three
tiles would no longer fit side by side. A phone keeps plans under the names too.

- **A.** Two columns in a planned tile, the marks at their size now. (Recommended: 289u tall, from 511u, and nothing gets
  smaller.)
- **B.** Two columns, shorter rows and smaller marks: 235u.
- **C.** One column with shorter rows and smaller marks: 403u.

## Rounds

- **1, 2026-12-30:** the first options.
