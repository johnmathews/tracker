import { numberWord } from '@/lib/words'

/* What sync says when the server didn't keep a change. */
export const CONFLICT_NOTICE =
  'A plan was changed on another device, so this device now shows that version.'
export const DETAILS_CONFLICT_NOTICE =
  'An item’s notes or details were changed on another device, so this device now shows that version.'
export const TRACKER_CONFLICT_NOTICE =
  'A tracker was changed on another device, so this device now shows that version.'
/** A write refused because the account is at its quota (413 `quota`, docs/api.md §3). */
export const QUOTA_NOTICE = 'Your account is full, so a change was undone here.'
/** A new tracker refused because the account already holds the most it may (409 `too-many`). */
export const TRACKER_FULL_NOTICE =
  'The account already holds 100 trackers, deleted ones included, so the new tracker was removed here.'
export const REFUSED_NOTICE =
  'The server refused a change, so it was undone here. Reload to see what was saved.'
/** What a programme's plan write refused (409 `programme-tracker`) says, naming the tracker. */
export function programmeNotice(tracker: string): string {
  return `Your change to ${tracker}’s plan wasn’t saved: a programme’s plan changes only through its own controls, so it was undone here.`
}

/**
 * What marks refused as too late (409 `locked-day`, spec §8) say: the first by its item and day,
 * and how many more. The app never drops a mark silently.
 */
export function lateNotice(marks: { name: string; day: string }[]): string {
  const [first] = marks
  if (marks.length === 1) {
    return `Your mark for ${first!.name} on ${first!.day} reached the server too late: that day is locked, so it was undone here.`
  }
  return `Your marks for ${first!.name} on ${first!.day} and ${numberWord(marks.length - 1)} more reached the server too late: those days are locked, so they were undone here.`
}

/**
 * What rest days refused as too late (409 `locked-day`, K220) say: the first by its tracker and
 * day, and how many more. A rest day set or cleared alike: the change is undone either way.
 */
export function lateRestNotice(days: { tracker: string; day: string }[]): string {
  const [first] = days
  if (days.length === 1) {
    return `Your change to ${first!.tracker}’s rest day on ${first!.day} reached the server too late: that day is locked, so it was undone here.`
  }
  return `Your changes to ${first!.tracker}’s rest day on ${first!.day} and ${numberWord(days.length - 1)} more reached the server too late: those days are locked, so they were undone here.`
}
