# 2026-12-29: nothing typed is lost

> Purpose: what a review of the web app found and what changed. The decisions are K445 to K452.

## 1. What was asked

John asked for a review of the whole codebase, then for the web app's findings to be fixed, starting with the
ones that lose data.

## 2. What changed

- **Sync:** an edit survives a lost reply, a plan edited twice offline, full or blocked browser storage, and a reply that
  stalls half-way. A refused change leaves the screen at once, as its notice says.
- **Notes:** opening a note and leaving it no longer changes it. Checklists, characters by name, single "~" and
  links with brackets stay as written.
- **Sign-in:** the next person in a tab starts with a clean page. A kept demo whose reply was lost carries on as
  the account.
- **Programmes:** a start with no answer says so. Text typed while the builder saves is asked about. The chart
  puts a change on its own day across a month end.
- **Export** has the programme library and every run, and import counts programmes.
- **Closing a page:** a plan number in Safari, a tracker's name on Save, and words on Profile are saved.
- **Keyboard, touch and screen readers:** a second finger no longer moves or drops what is being dragged. Focus
  goes to the first problem in the builder, to a new token's name, and to the next programme after one is removed. A
  day's column is called a rest day only when it is one.
- **Another week on screen** stays there when Sunday passes.
- **Ask:** Stop works while this device's changes are still being saved, and the question goes back in the box.
- **Moving between trackers:** a slide that starts while another is wrapping round leaves no copy behind, and Edit plan
  opening mid-slide stops the slide.
- **Colours:** lint refuses a colour by name (`text-[red]`) and a raw variable in the short form (`bg-(--canvas)`), and a
  test holds the emails' colours to the light theme.

## 3. Worth knowing

- **The keyed page saved as it closed.** Making the page again for a new person made the old one save its
  drafts, and by then the new person was signed in. `useSamePerson()` is the check; any new place that saves on close
  needs it.
- **A test can pass for the wrong reason.** Each new test for something that already worked was checked by
  breaking the line it guards. One passed anyway, because a dialog in the same test blocked every swipe.
- **Two tests held wrong wording.** They expected a start with no answer to say nothing had changed, and the
  100-tracker message to suggest deleting one. Deleted trackers count, so that frees no room.
- **`vue/no-v-html` is on now.** Each use says why it is safe.

## 4. What is deliberately not done

- An activity whose recommended days can't meet its goal is still missing from Today. It needs a rule from John.
- Changing a setting can still put back an old daily target. It waits for a change in the API.
