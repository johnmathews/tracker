# Today in words, and one activity dialog

**Question:** how a row on Today says its plan, where the charts go in an activity's dialog, and how a change to a
programme's activity is saved from there. John: "its a lot of numbers. can we try "2 sets of 15" ... and leave out the
"0 of 2 this week"", "i still want the tiles to be centered, even at 100% width", and, on the dialog, "i want this
harmonized and consistent ... when i click on the activity name i need to see my notes and my reps and schedule for it,
with the ability to adjust the weight, reps, increase rate etc easily."

**Status:** decided, 2026-12-30: 1B, 2A and 3A

**Link:** https://claude.ai/artifact/F2VfULYaHApPZYbnLoaPnt (slug `71955971-f8dd-40a4-8400-dc5a18c25ba5`)

`proto.js` and `proto.css` draw every window and dialog, live.

## Options

1. A row on Today. In all three the plan is in words, the week's count is gone and each list is centred by itself.
   - **1A.** The plan after the name, on its line.
   - **1B.** The plan under the name. (Recommended: names and plans each line up, and a phone reads the same.)
   - **1C.** The plan at the right, where the week's count was.
2. The dialog, the same in a programme or out of one: plan, increase and recommended days at the left, notes, details
   and recent weeks at the right.
   - **2A.** Charts in a section of their own, at the bottom. (Recommended: out of the way, with no extra press.)
   - **2B.** The same section, closed until it is pressed.
3. A programme's change, typed in the box.
   - **3A.** Saved on leaving the box, from today, with a line that says the weeks and Undo. (Recommended: as every
     other activity saves.)
   - **3B.** Nothing changes until Confirm change.

## Decision

John picked **1B**, **2A** and **3A**, the recommended option each time, on 2026-12-30. The decision IDs are in
[docs/decisions.md](../../../../docs/decisions.md).

## Rounds

- **1, 2026-12-30:** the first options.
