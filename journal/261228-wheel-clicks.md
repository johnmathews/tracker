# 2026-12-28: a lighter push with a mouse

> Purpose: why a mouse wheel changes tracker after three clicks, and where the count is set. The
> decisions are K420 and K421.

## 1. What John asked for

John found that a mouse had to push "just a bit too much" to reach the next or previous tracker. He
remembered four lines, and asked for three, perhaps as a Labs setting.

## 2. What was there

- The count was four, the constant `EDGE_CLICKS` (K345).
- A wheel step counts as a click when it is 50px or more after 100ms of silence, or comes in lines.
- Any other step is measured as a trackpad's: its pixels add up to 0.30 of the window.

## 3. What changed

- Three clicks is the default for every account.
- Settings › Labs › Wheel clicks to change tracker sets it from 1 to 6, saved with the account.
- A trackpad and a finger need the same push as before.

## 4. Why three clicks was not enough

- John tried three and it still felt "a bit difficult".
- A recording of John's mouse showed one step a click: 12px or 13px in 14 of the 15, and 80px once, in
  a hard spin. No click had counted. The wheel went by the trackpad's rule: over 20 slow clicks, or a hard spin.
- The old rule had only met simulated clicks of 100px.

## 5. The new click rule

- A click is now 10px or more after 25ms of quiet.
- John's trackpad recording has no such step: after a pause of 20ms its steps are 4px or less.
- The mouse recording is now a fixture, replayed against the real wheel handler beside the trackpad's.

## 6. Outcome

- John tried three clicks with the mouse, and the trackpad, on a copy of the local data: both feel good.
- Three stays the default.

## 7. What is deliberately not done

- The mouse's clicks are not told from a trackpad's steps by anything but size and timing. A mouse that
  sends steps under 10px still goes by the trackpad's rule. None has been recorded.
