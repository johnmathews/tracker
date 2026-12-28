# 2026-12-28: yes or no, a traffic light, or a count

> Purpose: why a food now has a measure, what the new Habits kind is, and what was found while
> building them. The decisions are K424 to K428, and the rules are in
> [the spec](../docs/specs/2026-12-28-measures.md).

## 1. What John asked for

A food was eaten or not. John wanted to choose, for anything that isn't exercise, between a tick or a
cross, a traffic light, and a number with a target: "5 cups of water each day", "did you have enough
vegetables".

## 2. What was picked

From the mockup: a traffic light is its colour alone, only green counts, and the choice is there on
"any new kind of tracker that isn't exercise". That last one brought the Habits kind,
whose name John confirmed after trying it.

John then tried it on the laptop, typed A day 2, Unit 3, Times a week 7, and read it as 3 units, twice a
day: "i think its unclear or nonsensical". Three labels side by side left the reader to join them up.
A second mockup had the goal as a sentence and as three boxes with better labels, and John picked the
sentence: "Goal [5] [cups] a day, on [7] days a week" (K428). A unit now has to be a word, since a
number there was half of the confusion.

## 3. What was found on the way

- **A count made on a Wednesday.** A change to a number counts from today, so Monday and Tuesday would
  have kept a target of 1. A change of measure is now the whole week's, its number included.
- **Older tabs.** A tab on yesterday's code drops the measure and would have erased it with its next
  edit. The app now says "yes" out loud, and the API reads silence as "keep what is saved".
- **The two halves differed twice.** The API was built apart from the app. It read 2.5 cups a day as 1
  where the app read 3, and gave a habit without a goal 7 where the app gave 3. Both have a test now.
- **A frozen clock.** The browser tests stop the clock, so three presses in a row look like a triple
  press, which empties the box. The test moves the clock on between presses.

## 4. What is deliberately not done

- A limit, such as "at most 2 coffees". Every target is one to reach.
- Counts above 20 a day.
- Food and habits in programmes.
- If an older tab removes a food and then undoes it, the food comes back as yes or no.
