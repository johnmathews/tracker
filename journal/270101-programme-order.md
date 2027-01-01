# 270101: The order of the programmes

John looked at the programmes on a phone and thought the recommended days weren't there. They were, in a border too thin to
see, and Kettlebells had none at all on Friday because its two days had passed. From there John asked for the larger thing: the
programmes should take turns, and a missed day should move the rest along. Decisions K513 to K521.

## 1. What John picked

- Mockup `270101-programme-order`, 1 A: the Order tab is a list with dates. 2 A: a thick border on every planned day on a phone.
- "Shift along" for a missed day, over skipping it: "shifting keeps it even".

## 2. What the real marks settled

John's week was replayed through the rules before anything was built. Two rules came from it:

- **Half a session.** John had marked push-ups alone on Tuesday. Counting any mark as the session would have skipped the other five
  activities.
- **Making up a miss isn't a turn.** A reader who checked the spec found that ticking Tuesday's get-up on Friday would have
  counted as a Kettlebells day.

## 3. What nearly went wrong

- **The export dropped the order.** Settings › Export copies what only the server has, and it copied lists. The order is an
  object, so every file would have gone without it, with no message.
- **A read could undo a save.** A read that takes up changed sessions wrote back the order it had loaded. Another device saving in
  between lost its change. It now works it out again under the lock.
- **A test run that tested nothing.** The script that breaks one rule at a time reported that no test caught anything. The
  copies had no fixtures, so no test had started. It now has a control that must pass.

## 4. What the last review found

Three reviewers read the change before it went live. Each fault below was reproduced, then fixed with a test that failed first.

- **A file could stall the API for everybody.** A count in an imported order set how long a loop ran, with no limit. It is
  limited now, and a file's order larger than the app could make is left out.
- **A programme restarted twice lost its places**, and one restarted from tomorrow read as a rest day until then.
- **The app drew a session done today at the end** when its row went first, where the server keeps it first. A second change
  made before the answer then saved the wrong order. The app and the server were compared on 4,612 random changes: the places
  now agree in every one, and the code before the fix differed in 56.
- **A mark made during a slow read** left the old order on the page, and the next move was refused as another device's.
- Smaller ones: focus lost when the order changes, a wrong position said to a screen reader, a dimmed grip that still dragged,
  and an error shown after the update until the first read.

The docs check found the README unchanged and several pages still describing the old Today. They are rewritten.

Still only confirmed in Chromium's phone emulation: dragging with a finger. John was asked to try it on an iPhone and said to
ship.

## 5. What is deliberately not done

Two programmes on one day, orders of other lengths, goals that move with the order, and reminders (spec §9).
