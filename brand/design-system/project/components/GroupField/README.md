The activity page's Group field (K280): plain words that put a strength or mobility activity in a group, offering the tracker's groups as you type, or a new one. Where it shows is the account's Settings › Labs › Activity group (K407, K408): after the name (Name line, every account's until it picks) or in a Group section of its own (Section).

## Use

- **Where:** on the activity page, for a strength or mobility activity in the week, or a new one. A programme's activity has none, since its plan is its programme's. A new activity's field waits, disabled, until its name goes in.
- **After the name (`place="name"`, K407):** no label. It sits right after the name, on the name's line (10u after it), and wraps under the name when the two don't fit, as on a phone. In a group it reads "(Upper body)" in the name's serif at the name's size, weight 400, in `ink-secondary`; in none it reads "Add to a group" in the sans at the page's text size, in `ink-secondary`. Under the pointer the words turn `ink`. The field lies over the words, unseen, so a press or Tab on them is a press in the field: it opens in place, at least 220u wide, the brackets gone and the typed words in the sans at the text size, in `ink`. A pick or Enter saves and shows the brackets again. While a new activity has no name the field itself shows, disabled, its placeholder the words.
- **In the Group section (`place="section"`, K408):** no label, as the section's heading names it. The plain words under the heading, "Add to a group" in `ink-secondary` while empty. The section (ItemPage card) adds "Remove from group" on the heading line and a line under the field naming the group's other activities.
- **The labelled form** (no `place`): the label "Group" at the left in the page's label column (K321; above, outside a page that provides `LABEL_COLUMN`), the plain words to its right. The app no longer uses it; the style guide keeps it.
- **Look:** plain words with no box, fill or border, as every field on the page (K262). It has no hint line (K318). A group's name is at most 40 characters.
- **The list:** on focus, and as you type, a panel under the field (Menu card's look: `panel`, 1px `line` edge, `radius-lg`, the overlay shadow; at most 360px wide, its left under the words) lists the groups whose names hold the words, in plan order, each with its size on the right in `ink-secondary` ("4 activities"). When no group is called what was typed, the last option is "New group “Archer”". The option the arrows are on takes a `tile` fill, as one under the pointer does; each is at least 44px tall.
- **Saving:** a pick, Enter or leaving the field saves it, as the page's other fields do (K259). The activity joins the group at its top, or starts a new group where it stands (K280). An empty field takes it out of its group, to just after it. Typing the group it is in already, in any case, changes nothing.
- **Escape:** shuts the list; a second Escape puts the saved group back in the field (after the name, it also leaves the field, showing the words again).

## States

After the name: in a group, in none, open for typing, disabled (a new activity with no name yet). In the section: empty, holding a group. Labelled: empty, holding a group, disabled. The list open with an option picked out; a new group offered; focus by keyboard (the 2px focus ring), none from a pointer.

## Accessibility

- The ARIA combobox pattern: the input has `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded` and `aria-controls` naming the listbox, and `aria-activedescendant` naming the option the arrows are on, so focus stays in the field. The listbox is named "Groups".
- With no label (after the name, in the section) the input is named "Group" by `aria-label`; the words over it are `aria-hidden`, so a screen reader hears the field's value once. In the labelled form the label is a real `<label>`. The field has no `aria-describedby` (K318).
- `ink-secondary` on `canvas` and on `panel` meets 4.5:1 in both themes, at the serif's 28px and the sans's 16px.

## You provide

The activity's group ("" for none), where it sits (`place`: `name` or `section`; none for the labelled form), the tracker's groups with their sizes, whether it waits (`disabled`), and what to do with the group settled on.
