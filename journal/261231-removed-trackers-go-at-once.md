# 261231: Removed trackers go at once

John's iPhone still showed two trackers he had removed, names and no boxes. He asked whether the week starts on a Sunday. It
starts on a Monday, and both trackers were stored as ended from Monday 28 December. The app showed them anyway. Decision K510.

## 1. Two causes

- **The phone.** Its days are one strip that holds four weeks and shows one. A tracker had a screen while it was in any week
  the strip held, so a removed one stayed about four weeks. K389 had kept its rows on purpose, so that it "never looks
  empty". Last 7 and Last 14 days did the same on a laptop, for up to two weeks.
- **Programmes.** Delete tracker ended the run from today, and the tracker stayed in the week the run ended in. Removed on a
  Tuesday, it came back at the next read and stayed until Monday. A test expected that.

## 2. The rule now

While today is on show, only this week's trackers have a screen. Go back a week and the removed ones are there, with
their marks. There is no migration, and trackers removed before go too. The exception is a programme removed earlier this same week,
which is stored as ending next Monday and stays until then.

## 3. What came with it

- K389 kept the screen partly because a phone with no tracker has no strip to swipe back. The arrows now move the days
  themselves then.
- A removed tracker read in an old week has no screen when this week comes back. The page rests on its neighbour.
- A programme removed with an earlier week on screen left the device and the server with different ends, and the device
  would have sent its own again with every save. It takes the server's.

## 4. What the review found

- **Confirmed, fixed.** In Last 7 days on a phone, a removed tracker read a day back gave way to Today, not its neighbour.
- **Confirmed, fixed.** A long tracker jumped from its top to its foot when a removed one over it went. Chrome keeps the place
  by itself, so the browser test turns that off to stand in for iOS Safari.
- **Confirmed, fixed.** A programme set to end later, then deleted, stayed "running" with no tracker. It now ends from today.

## 5. What is deliberately not done

- **End programme** still leaves the tracker on show until its week is over. John asked about removing.
- **Add activity in the sidebar for a programme.** John could not find how to add one: it is on the Programme page only. It
  waits on his answer, and a mockup.
