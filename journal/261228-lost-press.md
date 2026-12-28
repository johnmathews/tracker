# 2026-12-28: a press that went nowhere

> Purpose: why a press straight after typing in an activity's plan was lost, and how it lands now. The
> decision is K430.

## 1. What was wrong

- Type a new goal on an activity's page on a laptop, then press a day: the day isn't chosen.
- A browser test for K429 failed on it. By hand-timed presses it was lost every time, on `main` too.
- Leaving a box saves it, and the browser leaves the box as the mouse button goes down. A changed goal
  adds lines under the days. The activity's modal is centred in the window, so all of it moves before
  the button comes up, and the click lands on nothing.

## 2. How far it reached

Measured at 1280px and 1600px, on an exercise, a food and a cardio item:

| Typed in | Then pressed | Lost |
| --- | --- | --- |
| The goal | A day, Save or Change day | Always |
| Sets, reps or minutes | Change day | Always |
| Sets, reps or minutes | A day or Save | Never: they moved 15px or less |

## 3. The fix

- A box left by a press waits for the press to land, then saves, just before the button does its work.
  Save and Add therefore see the new value.
- A press that ends in no click saves a moment later. Enter and Tab save at once, as before.
- Save already waited like this for a missing name (K389).

## 4. What was tried on paper first

John agreed to keeping the top of the window still. The measurements showed Save, at the window's foot,
would then move twice as far, so its press would still be lost. The fix above changes nothing on screen,
so it needed no mockup.

## 5. What is deliberately not done

- Notes and details still save as they are left. They change the page's height only when they show an error.
- The window still moves when a goal changes, but only after the press.
