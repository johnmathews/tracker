# 2026-12-30: the limits on a request, after a review

> Purpose: what a second reading of the limits from 29 December changed. The rules are in K467.

## 1. What changed

- **An account waits for at most 12 large answers**, where it was 5. An agent that marks a day's items sends more than 5
  calls at once, and a week with several programmes reads each run at once.
- **An agent's refused call gets an error it can read**, which says that nothing was done and to send the call again. A
  503 reached it as "Server returned an error response".
- **Three rules have a test now**: an agent's turn and Ask's turn are over before the answer is sent, and an account has
  one large answer at a time.
- **The docs say more**: the last days for a start and a change, the 200 items in a week, and how large answers take
  turns.

## 2. What is deliberately not done

- **Imports from one account wait for each other** before they count towards the 12. They are read one at a time anyway.
- **An import may keep a count for an activity its run never had.** Only a file edited by hand holds one.
