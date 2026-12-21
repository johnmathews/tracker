# Today's fill, even round the name

> Purpose: why today's filled day name stops short of the rule, and how its even space is worked
> out (K364).

## 1. The ask

John sent a laptop screenshot with Monday today and Today's highlight on Orange. The fill had
round top corners and a square foot on the day names' rule. It had 17.5px of fill over the name
and 39.5px under it. He asked for round bottom corners and the same space under the name as over
it.

## 2. Where the extra space came from

The name's button is two lines tall, so "rest" fits under the name without moving it (K223). On a
plain day that second line is empty, and the fill ran through it to the rule. A phone has the same
free line: 4px of fill over the name, 26px under.

## 3. The pick

Mockup `261221-today-fill-round` showed two ways:

- **A:** the fill stops under the name, and no name moves.
- **B:** the fill keeps its height, and every name moves to the middle.

B would move a name whenever its day is pressed for rest. John picked A, with the phone too.

## 4. How it is built

- `--today-foot` is the free line: the button's height less its padding and the name's line. Each
  today cell works it out for itself, because a folded grid sets its own sizes. A root token would
  carry the laptop's sizes onto a phone.
- Folded, the fill moved from the button's background to its `::before`, so it can stop short of
  the foot and keep round corners.
- On a rest day "rest" fills the free line, so the fill runs to the foot again. Its space stays
  even round the two lines.
- `e2e/today-border.spec.ts` measures the painted boxes: the same space over the first line as
  under the last, and four equal corners. The strip's copy is found next to its own grid, since
  every tracker on the page has a copy of its names.
